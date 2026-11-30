import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  admissionFollowUps,
  applications,
  attendanceLogs,
  auditLogs,
  courses,
  districts,
  examsAndResults,
  franchises,
  idSequences,
  loginAttempts,
  passwordResetHistory,
  payments,
  refundRequests,
  staffLeaveRequests,
  staffWorkReports,
  studentLoginOtps,
  students,
  userSessions,
  users,
} from '../db/schema.ts';
import {
  generateRecoveryCodes,
  generateStrongTempPassword,
  hashPassword,
  isValidEmail,
  isValidIndianMobile,
  rateLimit,
  sanitizeText,
  sha256Hex,
  signReauthToken,
  verifyPassword,
} from '../lib/security.ts';
import { createServerSession } from '../lib/sessionHelper.ts';
import {
  DEFAULT_ROLE_PERMISSION_MATRIX,
  requireAuth,
  requireModulePermission,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';
import { generateNextStudentId } from './advancedRoutes.ts';

export const multiUserRouter = Router();

const ROLE_USER_PREFIX: Record<string, string> = {
  super_admin: 'SPI/SA',
  admin: 'SPI/ADM',
  franchise: 'SPI/FR',
  student: 'SPI/STU',
  exam_controller: 'SPI/EXM',
  office_manager: 'SPI/OFF',
  admission_officer: 'SPI/ADO',
  accountant: 'SPI/ACC',
  district_coordinator: 'SPI/DC',
  staff: 'SPI/STA',
};

const ALL_VALID_ROLES = [
  'super_admin',
  'admin',
  'franchise',
  'student',
  'exam_controller',
  'office_manager',
  'admission_officer',
  'accountant',
  'district_coordinator',
  'staff',
] as const;

async function nextSequence(prefix: string): Promise<number> {
  const existing = await db.select().from(idSequences).where(eq(idSequences.prefix, prefix)).limit(1);
  if (existing.length === 0) {
    await db.insert(idSequences).values({ prefix, lastSeq: 1 });
    return 1;
  }
  const nextSeq = existing[0].lastSeq + 1;
  await db
    .update(idSequences)
    .set({ lastSeq: nextSeq, updatedAt: new Date() })
    .where(eq(idSequences.id, existing[0].id));
  return nextSeq;
}

export async function generateNextUserCode(role: string, districtCode?: string): Promise<string> {
  const normalizedRole = role === 'state_admin' ? 'admin' : role;
  const year = new Date().getFullYear();
  if (normalizedRole === 'student') {
    const seq = await nextSequence(`SPI/STU/${year}`);
    return `SPI/STU/${year}/${String(seq).padStart(5, '0')}`;
  }
  if (normalizedRole === 'franchise') {
    const dist = (districtCode || 'DHB').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'DHB';
    const seq = await nextSequence(`SPI/FR/${year}`);
    return `SPI/${dist}/FR/${year}/${String(seq).padStart(4, '0')}`;
  }
  const prefix = ROLE_USER_PREFIX[normalizedRole] || 'SPI/USR';
  const seq = await nextSequence(prefix);
  return `${prefix}/${String(seq).padStart(4, '0')}`;
}

export async function generateUniqueUsername(baseName: string): Promise<string> {
  const clean =
    baseName
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 20) || 'spi_user';

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.username, clean)).limit(1);
  if (existing.length === 0) return clean;
  for (let i = 0; i < 10; i++) {
    const candidate = `${clean}_${crypto.randomInt(100, 999)}`;
    const dup = await db.select({ id: users.id }).from(users).where(eq(users.username, candidate)).limit(1);
    if (dup.length === 0) return candidate;
  }
  return `${clean}_${Date.now().toString().slice(-4)}`;
}

async function recordAudit(
  req: AuthRequest,
  action: string,
  entityType: string,
  entityId: string | number = '',
  details = '',
  previousValue = '',
  updatedValue = ''
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId: req.authUser?.id ?? null,
      actorEmail: req.authUser?.email ?? 'system',
      action,
      entityType,
      entityId: String(entityId),
      previousValue: previousValue.slice(0, 400),
      updatedValue: updatedValue.slice(0, 400),
      sessionId: req.sessionId ?? '',
      ipAddress: req.ip || req.socket.remoteAddress || '',
      userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
      details: details.slice(0, 500),
    });
  } catch (err) {
    console.error('Multi-user audit insert error:', err);
  }
}

function formatUserResponse(u: typeof users.$inferSelect) {
  return {
    id: u.id,
    uid: u.uid,
    userCode: u.userCode,
    username: u.username,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    department: u.department,
    designation: u.designation,
    assignedResponsibilities: u.assignedResponsibilities,
    districtId: u.districtId,
    franchiseId: u.franchiseId,
    status: u.status,
    mustChangePassword: u.mustChangePassword,
    twoFactorEnabled: u.twoFactorEnabled,
    customPermissions: u.customPermissions,
    permissionMatrix: u.permissionMatrix,
    lastLoginAt: u.lastLoginAt,
    lastLoginIp: u.lastLoginIp,
    lockedUntil: u.lockedUntil,
    isSample: u.isSample,
    createdAt: u.createdAt,
  };
}

// ==================== 1. STUDENT ROLL NUMBER + DOB + MANDATORY VERIFIED OTP LOGIN ====================

async function resolveStudentByRollAndDob(rollNumber: string, dob: string) {
  const cleanRoll = rollNumber.trim().toUpperCase();
  const cleanDob = dob.trim();

  // Direct match on students table
  let studentRows = await db
    .select()
    .from(students)
    .where(and(ilike(students.rollNumber, cleanRoll), eq(students.isDeleted, false)))
    .limit(1);

  // Fallback: match via examsAndResults.rollNumber
  if (studentRows.length === 0) {
    const examMatch = await db
      .select()
      .from(examsAndResults)
      .where(ilike(examsAndResults.rollNumber, cleanRoll))
      .limit(1);
    if (examMatch.length > 0) {
      studentRows = await db
        .select()
        .from(students)
        .where(and(eq(students.id, examMatch[0].studentId), eq(students.isDeleted, false)))
        .limit(1);
    }
  }

  if (studentRows.length === 0) return null;
  const student = studentRows[0];

  let effectiveDob = student.dob?.trim() || '';
  if (!effectiveDob && student.applicationId) {
    const appRow = await db.select().from(applications).where(eq(applications.id, student.applicationId)).limit(1);
    effectiveDob = appRow[0]?.dob?.trim() || '';
  }

  if (!effectiveDob || effectiveDob !== cleanDob) {
    return null;
  }

  const userRows = await db.select().from(users).where(eq(users.id, student.userId)).limit(1);
  if (userRows.length === 0) return null;
  return { student, user: userRows[0] };
}

multiUserRouter.post('/api/auth/student-roll-login/request-otp', rateLimit('student_roll_otp', 10, 60_000), async (req, res) => {
  try {
    const rollNumber = sanitizeText(req.body?.rollNumber, 60).toUpperCase();
    const dob = sanitizeText(req.body?.dob, 20);
    if (!rollNumber || !dob) {
      return res.status(400).json({ error: 'Roll Number and Date of Birth are required.' });
    }

    const match = await resolveStudentByRollAndDob(rollNumber, dob);
    if (!match) {
      return res.status(401).json({ error: 'Roll Number and Date of Birth do not match any active student record.' });
    }

    if (match.user.status === 'suspended' || match.user.status === 'inactive') {
      return res.status(403).json({ error: 'Student account is inactive or suspended. Contact Administration.' });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    await db.insert(studentLoginOtps).values({
      userId: match.user.id,
      studentId: match.student.id,
      rollNumber,
      dob,
      otpHash: sha256Hex(otp),
      deliveryChannel: 'mobile_and_email',
      expiresAt: new Date(Date.now() + 10 * 60_000),
    });

    const phone = match.student.mobile || match.user.phone || '';
    const maskedPhone = phone.length >= 4 ? `XXXXXX${phone.slice(-4)}` : 'registered contact';
    const emailParts = match.user.email.split('@');
    const maskedEmail =
      emailParts.length === 2 ? `${emailParts[0].slice(0, 2)}***@${emailParts[1]}` : 'registered email';

    res.json({
      message: `Verification OTP dispatched to ${maskedPhone} and ${maskedEmail}.`,
      maskedContact: `${maskedPhone} / ${maskedEmail}`,
      ...(process.env.NODE_ENV !== 'production' ? { previewOtpHint: otp } : {}),
    });
  } catch (err) {
    console.error('Student roll OTP request error:', err);
    res.status(500).json({ error: 'Unable to send student login OTP.' });
  }
});

multiUserRouter.post('/api/auth/student-roll-login/confirm', rateLimit('student_roll_confirm', 15, 60_000), async (req, res) => {
  try {
    const rollNumber = sanitizeText(req.body?.rollNumber, 60).toUpperCase();
    const dob = sanitizeText(req.body?.dob, 20);
    const otp = sanitizeText(req.body?.otp, 12);
    const rememberSession = req.body?.rememberSession !== false;
    const ip = req.ip || req.socket.remoteAddress || '';
    const ua = String(req.headers['user-agent'] || '').slice(0, 200);

    if (!rollNumber || !dob || !otp) {
      return res.status(400).json({ error: 'Roll Number, Date of Birth, and OTP are required.' });
    }

    const match = await resolveStudentByRollAndDob(rollNumber, dob);
    if (!match) {
      return res.status(401).json({ error: 'Invalid Roll Number or Date of Birth.' });
    }
    if (match.user.status === 'suspended' || match.user.status === 'inactive') {
      return res.status(403).json({ error: 'Student account is inactive or suspended.' });
    }

    const otpRows = await db
      .select()
      .from(studentLoginOtps)
      .where(
        and(
          eq(studentLoginOtps.userId, match.user.id),
          eq(studentLoginOtps.rollNumber, rollNumber),
          eq(studentLoginOtps.used, false)
        )
      )
      .orderBy(desc(studentLoginOtps.id))
      .limit(1);

    if (otpRows.length === 0 || otpRows[0].expiresAt < new Date() || otpRows[0].attempts >= 5) {
      return res.status(401).json({ error: 'OTP expired or invalid. Please request a fresh OTP.' });
    }

    if (otpRows[0].otpHash !== sha256Hex(otp)) {
      await db
        .update(studentLoginOtps)
        .set({ attempts: otpRows[0].attempts + 1 })
        .where(eq(studentLoginOtps.id, otpRows[0].id));
      await db.insert(loginAttempts).values({
        email: match.user.email,
        ipAddress: ip,
        userAgent: ua,
        success: false,
        suspicious: true,
        reason: 'student_roll_otp_invalid',
      });
      return res.status(401).json({ error: 'Invalid OTP code.' });
    }

    await db.update(studentLoginOtps).set({ used: true }).where(eq(studentLoginOtps.id, otpRows[0].id));
    await db
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date(), lastLoginIp: ip })
      .where(eq(users.id, match.user.id));

    await db.insert(loginAttempts).values({
      email: match.user.email,
      ipAddress: ip,
      userAgent: ua,
      success: true,
      suspicious: false,
      reason: 'student_roll_dob_otp_verified',
    });

    const { token } = await createServerSession(req, res, match.user, rememberSession);
    await db.insert(auditLogs).values({
      actorUserId: match.user.id,
      actorEmail: match.user.email,
      action: 'STUDENT_ROLL_OTP_LOGIN',
      entityType: 'user',
      entityId: String(match.user.id),
      ipAddress: ip,
      userAgent: ua,
      details: `Roll=${rollNumber}`,
    });

    res.json({ token, user: formatUserResponse(match.user) });
  } catch (err) {
    console.error('Student roll confirm error:', err);
    res.status(500).json({ error: 'Unable to verify student OTP.' });
  }
});

// ==================== 2. RE-AUTHENTICATION & 2FA RECOVERY CODES ====================

multiUserRouter.post('/api/auth/reauthenticate', requireAuth, rateLimit('reauth', 20, 60_000), async (req: AuthRequest, res) => {
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!password) {
      return res.status(400).json({ error: 'Current password is required to confirm identity.' });
    }
    const found = await db.select().from(users).where(eq(users.id, req.authUser!.id)).limit(1);
    if (found.length === 0 || !found[0].passwordHash) {
      return res.status(400).json({ error: 'Password authentication is not configured for this account.' });
    }
    const ok = await verifyPassword(password, found[0].passwordHash);
    if (!ok) {
      return res.status(401).json({ error: 'Incorrect password. Re-authentication denied.' });
    }
    const reauthToken = signReauthToken(req.authUser!.uid);
    res.json({ reauthToken, validMinutes: 10 });
  } catch (err) {
    console.error('Reauth error:', err);
    res.status(500).json({ error: 'Re-authentication failed.' });
  }
});

multiUserRouter.post('/api/auth/recovery-codes/regenerate', requireAuth, async (req: AuthRequest, res) => {
  try {
    const codes = generateRecoveryCodes(6);
    const hashes = codes.map((c) => sha256Hex(c.toUpperCase()));
    await db
      .update(users)
      .set({ recoveryCodesHash: hashes })
      .where(eq(users.id, req.authUser!.id));
    await recordAudit(req, 'RECOVERY_CODES_REGENERATED', 'user', req.authUser!.id, 'Generated 6 single-use 2FA recovery codes');
    res.json({
      recoveryCodes: codes,
      message: 'Store these single-use recovery codes securely. They will not be displayed again.',
    });
  } catch (err) {
    console.error('Recovery code generation error:', err);
    res.status(500).json({ error: 'Unable to generate recovery codes.' });
  }
});

// ==================== 3. CENTRALIZED USER MANAGEMENT & ACCOUNT REPORTS ====================

multiUserRouter.get(
  '/api/admin/users',
  requireAuth,
  requireModulePermission('users', 'view'),
  async (req: AuthRequest, res) => {
    try {
      const q = sanitizeText(req.query?.q || '', 100).toLowerCase();
      const roleFilter = sanitizeText(req.query?.role || '', 40);
      const statusFilter = sanitizeText(req.query?.status || '', 30);
      const districtParam = req.query?.districtId ? Number(req.query.districtId) : null;

      const [allUsers, allStudents, allFranchises, allDistricts] = await Promise.all([
        db.select().from(users).orderBy(desc(users.id)),
        db
          .select({
            userId: students.userId,
            enrollmentNo: students.enrollmentNo,
            rollNumber: students.rollNumber,
            registrationNo: students.registrationNo,
            mobile: students.mobile,
            districtName: students.districtName,
          })
          .from(students)
          .where(eq(students.isDeleted, false)),
        db
          .select({
            id: franchises.id,
            centerCode: franchises.centerCode,
            franchiseCodeId: franchises.franchiseCodeId,
            organizationName: franchises.organizationName,
          })
          .from(franchises),
        db.select({ id: districts.id, name: districts.name, code: districts.code }).from(districts),
      ]);

      const studentByUser = new Map<number, typeof allStudents>();
      for (const s of allStudents) {
        const list = studentByUser.get(s.userId) || [];
        list.push(s);
        studentByUser.set(s.userId, list);
      }
      const franchiseMap = new Map(allFranchises.map((f) => [f.id, f]));
      const districtMap = new Map(allDistricts.map((d) => [d.id, d]));

      const isDistrictScoped = req.authUser!.role === 'district_coordinator' && Boolean(req.authUser!.districtId);

      const enriched = allUsers
        .filter((u) => {
          if (isDistrictScoped && u.districtId !== req.authUser!.districtId) return false;
          if (roleFilter && u.role !== roleFilter) return false;
          if (statusFilter && u.status !== statusFilter) return false;
          if (districtParam && u.districtId !== districtParam) return false;

          if (!q) return true;
          const stRecords = studentByUser.get(u.id) || [];
          const fr = u.franchiseId ? franchiseMap.get(u.franchiseId) : undefined;
          const dist = u.districtId ? districtMap.get(u.districtId) : undefined;
          const haystack = [
            u.fullName,
            u.username,
            u.userCode,
            u.email,
            u.phone,
            u.role,
            u.department,
            u.designation,
            dist?.name || '',
            fr?.centerCode || '',
            fr?.franchiseCodeId || '',
            fr?.organizationName || '',
            ...stRecords.flatMap((s) => [s.enrollmentNo, s.rollNumber, s.registrationNo, s.mobile]),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        })
        .map((u) => {
          const stRecords = studentByUser.get(u.id) || [];
          const fr = u.franchiseId ? franchiseMap.get(u.franchiseId) : undefined;
          const dist = u.districtId ? districtMap.get(u.districtId) : undefined;
          return {
            ...formatUserResponse(u),
            districtName: dist?.name || '',
            franchiseCode: fr?.franchiseCodeId || fr?.centerCode || '',
            franchiseName: fr?.organizationName || '',
            studentIds: stRecords.map((s) => s.enrollmentNo),
            rollNumbers: stRecords.map((s) => s.rollNumber).filter(Boolean),
          };
        });

      res.json({ users: enriched });
    } catch (err) {
      console.error('Admin users search error:', err);
      res.status(500).json({ error: 'Unable to load user directory.' });
    }
  }
);

multiUserRouter.post(
  '/api/admin/users',
  requireAuth,
  requireModulePermission('users', 'manage_users'),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const fullName = sanitizeText(b.fullName, 120);
      const email = sanitizeText(b.email, 160).toLowerCase();
      const phone = sanitizeText(b.phone, 20);
      const role = sanitizeText(b.role || 'staff', 40);
      const department = sanitizeText(b.department || 'Academic Administration', 100);
      const designation = sanitizeText(b.designation || role.replace(/_/g, ' '), 100);
      const assignedResponsibilities = sanitizeText(b.assignedResponsibilities || '', 400);
      const districtId = b.districtId ? Number(b.districtId) : null;
      const franchiseId = b.franchiseId ? Number(b.franchiseId) : null;
      const customUsername = sanitizeText(b.username || '', 40).toLowerCase().replace(/[^a-z0-9_]/g, '');

      if (!fullName || !isValidEmail(email)) {
        return res.status(400).json({ error: 'Valid full name and email address are required.' });
      }
      if (!ALL_VALID_ROLES.includes(role as (typeof ALL_VALID_ROLES)[number])) {
        return res.status(400).json({ error: 'Invalid institutional role specified.' });
      }
      if (role === 'super_admin' && req.authUser!.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Admin may create another Super Admin account.' });
      }
      if (phone && !isValidIndianMobile(phone)) {
        return res.status(400).json({ error: 'Provide a valid 10-digit Indian mobile number.' });
      }

      const dupEmail = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
      if (dupEmail.length > 0) {
        return res.status(409).json({ error: 'An account with this email already exists.' });
      }

      let districtCode = 'DHB';
      if (districtId) {
        const dRow = await db.select().from(districts).where(eq(districts.id, districtId)).limit(1);
        if (dRow[0]?.code) districtCode = dRow[0].code;
      }

      const userCode = await generateNextUserCode(role, districtCode);
      let username = customUsername;
      if (username) {
        const dupU = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
        if (dupU.length > 0) {
          return res.status(409).json({ error: 'Requested username is already in use.' });
        }
      } else {
        username = await generateUniqueUsername(fullName);
      }

      const temporaryPasswordOnce = generateStrongTempPassword();
      const passwordHash = await hashPassword(temporaryPasswordOnce);
      const uid = `${role}_${crypto.randomUUID()}`;
      const permissionMatrix =
        b.permissionMatrix && typeof b.permissionMatrix === 'object'
          ? b.permissionMatrix
          : DEFAULT_ROLE_PERMISSION_MATRIX[role] || {};

      const inserted = await db
        .insert(users)
        .values({
          uid,
          userCode,
          username,
          email,
          fullName,
          phone: phone ? phone.replace(/\D/g, '').slice(-10) : '',
          role,
          department,
          designation,
          assignedResponsibilities,
          districtId,
          franchiseId,
          passwordHash,
          mustChangePassword: true,
          tempPasswordExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
          passwordHistory: [passwordHash],
          twoFactorEnabled: role === 'super_admin' || role === 'admin',
          permissionMatrix,
          status: 'active',
          createdBy: req.authUser!.email,
          isSample: false,
        })
        .returning();

      await db.insert(passwordResetHistory).values({
        targetUserId: inserted[0].id,
        targetEmail: email,
        targetUserCode: userCode,
        resetType: 'admin_temp_password',
        performedBy: req.authUser!.email,
        ipAddress: req.ip || '',
        notes: `New ${role} account created with 24h temporary password.`,
      });

      await recordAudit(
        req,
        'USER_ACCOUNT_CREATED',
        'user',
        inserted[0].id,
        `userCode=${userCode}, role=${role}, username=${username}`
      );

      res.status(201).json({
        user: formatUserResponse(inserted[0]),
        temporaryPasswordOnce,
        tempPasswordExpiresAt: inserted[0].tempPasswordExpiresAt,
      });
    } catch (err) {
      console.error('Create user error:', err);
      res.status(500).json({ error: 'Unable to create institutional user account.' });
    }
  }
);

multiUserRouter.post(
  '/api/admin/users/:id/reset-password',
  requireAuth,
  requireModulePermission('users', 'manage_users'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const existing = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'User account not found.' });
      const target = existing[0];

      if (target.role === 'super_admin' && req.authUser!.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Admin may reset a Super Admin password.' });
      }

      const temporaryPasswordOnce = generateStrongTempPassword();
      const newHash = await hashPassword(temporaryPasswordOnce);
      const nextHistory = [...(target.passwordHistory || []), newHash].slice(-5);
      const expiresAt = new Date(Date.now() + 24 * 60 * 60_000);

      await db
        .update(users)
        .set({
          passwordHash: newHash,
          mustChangePassword: true,
          tempPasswordExpiresAt: expiresAt,
          passwordHistory: nextHistory,
          failedLoginAttempts: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, id));

      // Revoke active sessions immediately so forced reset takes effect
      await db
        .update(userSessions)
        .set({ isActive: false, revokedAt: new Date(), revokedReason: 'admin_password_reset' })
        .where(eq(userSessions.userId, id));

      await db.insert(passwordResetHistory).values({
        targetUserId: target.id,
        targetEmail: target.email,
        targetUserCode: target.userCode || '',
        resetType: 'admin_temp_password',
        performedBy: req.authUser!.email,
        ipAddress: req.ip || '',
        notes: 'Forced password reset & active sessions revoked by administrator.',
      });

      await recordAudit(
        req,
        'ADMIN_FORCED_PASSWORD_RESET',
        'user',
        target.id,
        `Issued 24h temporary password for ${target.userCode || target.email}`
      );

      res.json({
        userCode: target.userCode,
        username: target.username,
        email: target.email,
        temporaryPasswordOnce,
        tempPasswordExpiresAt: expiresAt,
      });
    } catch (err) {
      console.error('Admin reset password error:', err);
      res.status(500).json({ error: 'Unable to reset user password.' });
    }
  }
);

multiUserRouter.post(
  '/api/admin/users/:id/unlock',
  requireAuth,
  requireModulePermission('users', 'manage_users'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const updated = await db
        .update(users)
        .set({ failedLoginAttempts: 0, lockedUntil: null })
        .where(eq(users.id, id))
        .returning({ id: users.id, email: users.email, userCode: users.userCode });
      if (updated.length === 0) return res.status(404).json({ error: 'User not found.' });
      await recordAudit(req, 'USER_ACCOUNT_UNLOCKED', 'user', id, `Unlocked ${updated[0].email}`);
      res.json({ message: 'Account unlocked successfully.' });
    } catch (err) {
      console.error('Unlock user error:', err);
      res.status(500).json({ error: 'Unable to unlock user account.' });
    }
  }
);

multiUserRouter.get(
  '/api/admin/account-reports',
  requireAuth,
  requireModulePermission('users', 'view'),
  async (_req: AuthRequest, res) => {
    try {
      const [allUsers, allDistricts, resetHistory, recentLoginLogs] = await Promise.all([
        db.select().from(users),
        db.select().from(districts),
        db.select().from(passwordResetHistory).orderBy(desc(passwordResetHistory.id)).limit(40),
        db.select().from(loginAttempts).orderBy(desc(loginAttempts.id)).limit(40),
      ]);

      const now = new Date();
      const roleCounts: Record<string, { total: number; active: number; suspended: number; inactive: number }> = {};
      for (const u of allUsers) {
        if (!roleCounts[u.role]) roleCounts[u.role] = { total: 0, active: 0, suspended: 0, inactive: 0 };
        roleCounts[u.role].total += 1;
        if (u.status === 'active') roleCounts[u.role].active += 1;
        else if (u.status === 'suspended') roleCounts[u.role].suspended += 1;
        else roleCounts[u.role].inactive += 1;
      }

      const districtBreakdown = allDistricts.map((d) => {
        const dUsers = allUsers.filter((u) => u.districtId === d.id);
        return {
          districtId: d.id,
          districtName: d.name,
          totalUsers: dUsers.length,
          students: dUsers.filter((u) => u.role === 'student').length,
          franchises: dUsers.filter((u) => u.role === 'franchise').length,
          staff: dUsers.filter((u) => !['student', 'franchise'].includes(u.role)).length,
        };
      });

      const lockedUsers = allUsers
        .filter((u) => u.lockedUntil && u.lockedUntil > now)
        .map((u) => ({
          id: u.id,
          userCode: u.userCode,
          username: u.username,
          fullName: u.fullName,
          email: u.email,
          role: u.role,
          lockedUntil: u.lockedUntil,
        }));

      res.json({
        summary: {
          totalAccounts: allUsers.length,
          activeAccounts: allUsers.filter((u) => u.status === 'active').length,
          suspendedOrInactive: allUsers.filter((u) => u.status !== 'active').length,
          lockedAccountsCount: lockedUsers.length,
          mustChangePasswordCount: allUsers.filter((u) => u.mustChangePassword).length,
          twoFactorEnabledCount: allUsers.filter((u) => u.twoFactorEnabled).length,
        },
        roleBreakdown: roleCounts,
        districtBreakdown,
        lockedUsers,
        passwordResetHistory: resetHistory,
        loginHistory: recentLoginLogs,
      });
    } catch (err) {
      console.error('Account reports error:', err);
      res.status(500).json({ error: 'Unable to generate account management reports.' });
    }
  }
);

// ==================== 4. FRANCHISE CENTRE PORTAL EXTENSIONS (STRICT ISOLATION) ====================

async function resolveOwnedFranchise(user: AuthRequest['authUser']) {
  if (!user) return null;
  if (user.franchiseId) {
    const f = await db.select().from(franchises).where(eq(franchises.id, user.franchiseId)).limit(1);
    if (f.length > 0) return f[0];
  }
  const byEmail = await db.select().from(franchises).where(eq(franchises.email, user.email)).limit(1);
  return byEmail[0] || null;
}

multiUserRouter.get(
  '/api/franchise/courses',
  requireAuth,
  requireRole(['franchise', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (_req: AuthRequest, res) => {
    try {
      const activeCourses = await db.select().from(courses).where(eq(courses.isActive, true)).orderBy(courses.id);
      res.json({ courses: activeCourses });
    } catch (err) {
      console.error('Franchise courses error:', err);
      res.status(500).json({ error: 'Unable to fetch courses.' });
    }
  }
);

multiUserRouter.post(
  '/api/franchise/register-student',
  requireAuth,
  requireRole(['franchise', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      let franchise = await resolveOwnedFranchise(user);
      if (user.role === 'franchise' && !franchise) {
        return res.status(403).json({ error: 'No authorized franchise centre is linked to your account.' });
      }
      if (req.body?.franchiseId && Number(req.body.franchiseId) !== franchise?.id) {
        if (user.role === 'franchise') {
          return res.status(403).json({ error: 'Franchise owners can only register students under their own centre.' });
        }
        const fOverride = await db.select().from(franchises).where(eq(franchises.id, Number(req.body.franchiseId))).limit(1);
        franchise = fOverride[0] || franchise;
      }
      if (!franchise) {
        return res.status(400).json({ error: 'Target franchise centre is required.' });
      }

      const b = req.body ?? {};
      const courseId = Number(b.courseId);
      const fullName = sanitizeText(b.fullName, 120);
      const fatherName = sanitizeText(b.fatherName, 120);
      const motherName = sanitizeText(b.motherName || 'Guardian', 120);
      const dob = sanitizeText(b.dob, 20);
      const gender = sanitizeText(b.gender || 'Other', 20);
      const mobile = sanitizeText(b.mobile, 20);
      const email = sanitizeText(b.email, 160).toLowerCase();
      const address = sanitizeText(b.address, 250);
      const pinCode = sanitizeText(b.pinCode || '783301', 10);
      const qualification = sanitizeText(b.qualification || '10th Pass', 100);

      if (!Number.isInteger(courseId) || !fullName || !fatherName || !dob || !isValidIndianMobile(mobile) || !isValidEmail(email)) {
        return res.status(400).json({ error: 'Course, full name, father name, DOB, valid mobile, and email are required.' });
      }

      const courseRows = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
      if (courseRows.length === 0) return res.status(404).json({ error: 'Selected course not found.' });
      const course = courseRows[0];

      let studentUserId: number;
      let generatedCredentials: { userCode: string; username: string; temporaryPasswordOnce: string } | null = null;
      const existingUser = await db.select().from(users).where(eq(users.email, email)).limit(1);

      if (existingUser.length > 0) {
        studentUserId = existingUser[0].id;
      } else {
        const userCode = await generateNextUserCode('student');
        const username = await generateUniqueUsername(fullName);
        const temporaryPasswordOnce = generateStrongTempPassword();
        const passwordHash = await hashPassword(temporaryPasswordOnce);

        const createdUser = await db
          .insert(users)
          .values({
            uid: `student_${crypto.randomUUID()}`,
            userCode,
            username,
            email,
            fullName,
            phone: mobile.replace(/\D/g, '').slice(-10),
            role: 'student',
            department: 'Student Portal',
            designation: 'Enrolled Student',
            districtId: franchise.districtId,
            franchiseId: franchise.id,
            passwordHash,
            mustChangePassword: true,
            tempPasswordExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
            passwordHistory: [passwordHash],
            permissionMatrix: DEFAULT_ROLE_PERMISSION_MATRIX.student,
            status: 'active',
            createdBy: user.email,
          })
          .returning();

        studentUserId = createdUser[0].id;
        generatedCredentials = { userCode, username, temporaryPasswordOnce };

        await db.insert(passwordResetHistory).values({
          targetUserId: studentUserId,
          targetEmail: email,
          targetUserCode: userCode,
          resetType: 'admin_temp_password',
          performedBy: user.email,
          ipAddress: req.ip || '',
          notes: `Provisioned via Franchise Centre ${franchise.centerCode}`,
        });
      }

      const appId = `APP-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
      const appInserted = await db
        .insert(applications)
        .values({
          applicationId: appId,
          userId: studentUserId,
          courseId: course.id,
          districtId: franchise.districtId,
          franchiseId: franchise.id,
          fullName,
          fatherName,
          motherName,
          dob,
          gender,
          mobile: mobile.replace(/\D/g, '').slice(-10),
          email,
          address: address || franchise.address,
          state: franchise.state,
          districtName: franchise.districtName,
          pinCode,
          qualification,
          status: 'approved',
          remarks: `Admitted directly via Franchise Centre ${franchise.centerCode}`,
        })
        .returning();

      const generatedIds = await generateNextStudentId(franchise.districtName, franchise.centerCode);
      const rollNumber = `SPEI-${(course.courseCode || 'GEN').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase()}-${crypto.randomInt(10000, 99999)}`;

      const studentInserted = await db
        .insert(students)
        .values({
          enrollmentNo: generatedIds.studentId,
          registrationNo: generatedIds.registrationNo,
          admissionNo: generatedIds.admissionNo,
          rollNumber,
          courseCode: course.courseCode || 'SPI-GEN',
          academicSession: generatedIds.session,
          centreCode: franchise.centerCode,
          fatherName,
          motherName,
          dob,
          gender,
          address: address || franchise.address,
          districtName: franchise.districtName,
          state: franchise.state,
          pinCode,
          mobile: mobile.replace(/\D/g, '').slice(-10),
          email,
          qualification,
          userId: studentUserId,
          applicationId: appInserted[0].id,
          courseId: course.id,
          districtId: franchise.districtId,
          franchiseId: franchise.id,
          admissionDate: new Date().toISOString().slice(0, 10),
          feeTotal: course.feesInr,
          feePaid: 0,
          status: 'active',
        })
        .returning();

      await db.insert(examsAndResults).values({
        studentId: studentInserted[0].id,
        courseId: course.id,
        examName: `${course.title} Assessment`,
        academicSession: generatedIds.session,
        examDate: '2027-02-15',
        examTiming: '10:00 AM – 01:00 PM IST',
        examCenter: franchise.organizationName,
        rollNumber,
        subjects: [
          { name: 'Paper I: Core Theory', maxMarks: 50, passingMarks: 20, obtainedMarks: 0 },
          { name: 'Paper II: Practical Evaluation', maxMarks: 50, passingMarks: 20, obtainedMarks: 0 },
        ],
        maxMarks: 100,
        passingMarks: 40,
        admitCardCode: `ADMIT-${crypto.randomInt(1000, 9999)}`,
        admitApproved: true,
        resultApproved: false,
        resultStatus: 'scheduled',
      });

      await recordAudit(
        req,
        'FRANCHISE_STUDENT_REGISTERED',
        'student',
        studentInserted[0].enrollmentNo,
        `Centre=${franchise.centerCode}, Roll=${rollNumber}`
      );

      res.status(201).json({
        student: studentInserted[0],
        generatedCredentials,
        message: 'Student registered and enrolled at your franchise centre.',
      });
    } catch (err) {
      console.error('Franchise student registration error:', err);
      res.status(500).json({ error: 'Unable to register franchise student.' });
    }
  }
);

multiUserRouter.post(
  '/api/franchise/collect-fee',
  requireAuth,
  requireRole(['franchise', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const studentId = Number(req.body?.studentId);
      const amountInr = Number(req.body?.amountInr);
      const paymentMode = sanitizeText(req.body?.paymentMode || 'Centre Cash / UPI', 60);
      const feeType = sanitizeText(req.body?.feeType || 'Tuition Installment', 60);

      if (!Number.isInteger(studentId) || amountInr <= 0 || amountInr > 500000) {
        return res.status(400).json({ error: 'Valid student ID and amount are required.' });
      }

      const found = await db.select().from(students).where(and(eq(students.id, studentId), eq(students.isDeleted, false))).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Student not found.' });
      const student = found[0];

      const ownedFranchise = await resolveOwnedFranchise(user);
      if (user.role === 'franchise' && (!ownedFranchise || student.franchiseId !== ownedFranchise.id)) {
        return res.status(403).json({ error: 'Access denied: cannot collect fees for another centre student.' });
      }

      const remaining = Math.max(0, student.feeTotal - student.feePaid);
      if (remaining > 0 && amountInr > remaining) {
        return res.status(400).json({ error: `Amount exceeds remaining fee balance (INR ${remaining}).` });
      }

      let commissionInr = 0;
      const effectiveFranchiseId = student.franchiseId || ownedFranchise?.id || null;
      if (effectiveFranchiseId) {
        const fRows = await db.select().from(franchises).where(eq(franchises.id, effectiveFranchiseId)).limit(1);
        if (fRows[0]?.commissionRate) {
          commissionInr = Math.round((amountInr * fRows[0].commissionRate) / 100);
        }
      }

      const receiptNo = `RCPT-${Date.now().toString().slice(-6)}-${crypto.randomInt(10, 99)}`;
      const payment = await db
        .insert(payments)
        .values({
          receiptNo,
          studentId: student.id,
          userId: student.userId,
          districtId: student.districtId,
          franchiseId: effectiveFranchiseId,
          amountInr,
          paymentMode,
          transactionRef: `FR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          feeType,
          status: 'paid',
          commissionInr,
        })
        .returning();

      await db
        .update(students)
        .set({ feePaid: student.feePaid + amountInr })
        .where(eq(students.id, student.id));

      await recordAudit(req, 'FRANCHISE_FEE_COLLECTED', 'payment', receiptNo, `Student=${student.enrollmentNo}, INR ${amountInr}`);
      res.status(201).json({ payment: payment[0], message: 'Fee collected and commission ledger updated.' });
    } catch (err) {
      console.error('Franchise fee collection error:', err);
      res.status(500).json({ error: 'Unable to record fee payment.' });
    }
  }
);

multiUserRouter.post(
  '/api/franchise/attendance',
  requireAuth,
  requireRole(['franchise', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const studentId = Number(req.body?.studentId);
      const date = sanitizeText(req.body?.date || new Date().toISOString().slice(0, 10), 20);
      const status = sanitizeText(req.body?.status, 20);
      const remarks = sanitizeText(req.body?.remarks || '', 200);

      if (!['present', 'absent', 'late'].includes(status)) {
        return res.status(400).json({ error: 'Invalid attendance status.' });
      }
      const found = await db.select().from(students).where(and(eq(students.id, studentId), eq(students.isDeleted, false))).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Student not found.' });

      const ownedFranchise = await resolveOwnedFranchise(user);
      if (user.role === 'franchise' && (!ownedFranchise || found[0].franchiseId !== ownedFranchise.id)) {
        return res.status(403).json({ error: 'Access denied: student belongs to another centre.' });
      }

      await db.insert(attendanceLogs).values({
        studentId,
        date,
        status,
        markedBy: user.fullName,
        remarks,
      });

      const logs = await db.select().from(attendanceLogs).where(eq(attendanceLogs.studentId, studentId));
      const presentCount = logs.filter((l) => l.status === 'present' || l.status === 'late').length;
      const pct = logs.length > 0 ? Math.round((presentCount / logs.length) * 100) : 100;
      await db.update(students).set({ attendancePercent: pct }).where(eq(students.id, studentId));

      res.status(201).json({ attendancePercent: pct, message: 'Attendance marked for centre student.' });
    } catch (err) {
      console.error('Franchise attendance error:', err);
      res.status(500).json({ error: 'Unable to mark attendance.' });
    }
  }
);

// ==================== 5. STAFF LEAVE REQUESTS & WORK REPORTS ====================

multiUserRouter.get(
  '/api/staff/leaves',
  requireAuth,
  requireRole(['staff', 'office_manager', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(staffLeaveRequests)
        .where(eq(staffLeaveRequests.userId, req.authUser!.id))
        .orderBy(desc(staffLeaveRequests.id));
      res.json({ leaves: rows });
    } catch (err) {
      console.error('Fetch staff leaves error:', err);
      res.status(500).json({ error: 'Unable to load leave requests.' });
    }
  }
);

multiUserRouter.post(
  '/api/staff/leaves',
  requireAuth,
  requireRole(['staff', 'office_manager', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const leaveType = sanitizeText(req.body?.leaveType || 'Casual Leave', 50);
      const fromDate = sanitizeText(req.body?.fromDate, 20);
      const toDate = sanitizeText(req.body?.toDate, 20);
      const reason = sanitizeText(req.body?.reason, 500);
      if (!fromDate || !toDate || !reason) {
        return res.status(400).json({ error: 'From date, to date, and reason are required.' });
      }
      const inserted = await db
        .insert(staffLeaveRequests)
        .values({
          userId: req.authUser!.id,
          staffCode: req.authUser!.userCode || '',
          staffName: req.authUser!.fullName,
          leaveType,
          fromDate,
          toDate,
          reason,
          status: 'pending',
        })
        .returning();
      await recordAudit(req, 'STAFF_LEAVE_SUBMITTED', 'staff_leave', inserted[0].id, `${leaveType}: ${fromDate} to ${toDate}`);
      res.status(201).json({ leave: inserted[0] });
    } catch (err) {
      console.error('Submit staff leave error:', err);
      res.status(500).json({ error: 'Unable to submit leave request.' });
    }
  }
);

multiUserRouter.get(
  '/api/staff/work-reports',
  requireAuth,
  requireRole(['staff', 'office_manager', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(staffWorkReports)
        .where(eq(staffWorkReports.userId, req.authUser!.id))
        .orderBy(desc(staffWorkReports.id));
      res.json({ reports: rows });
    } catch (err) {
      console.error('Fetch work reports error:', err);
      res.status(500).json({ error: 'Unable to load work reports.' });
    }
  }
);

multiUserRouter.post(
  '/api/staff/work-reports',
  requireAuth,
  requireRole(['staff', 'office_manager', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const reportDate = sanitizeText(req.body?.reportDate || new Date().toISOString().slice(0, 10), 20);
      const title = sanitizeText(req.body?.title, 160);
      const summary = sanitizeText(req.body?.summary, 1000);
      const tasksCompleted = Math.max(0, Number(req.body?.tasksCompleted || 0));
      if (!title || !summary) {
        return res.status(400).json({ error: 'Report title and summary are required.' });
      }
      const inserted = await db
        .insert(staffWorkReports)
        .values({
          userId: req.authUser!.id,
          staffCode: req.authUser!.userCode || '',
          staffName: req.authUser!.fullName,
          department: req.authUser!.department || 'General',
          reportDate,
          title,
          summary,
          tasksCompleted,
          status: 'submitted',
        })
        .returning();
      await recordAudit(req, 'STAFF_WORK_REPORT_SUBMITTED', 'work_report', inserted[0].id, title);
      res.status(201).json({ report: inserted[0] });
    } catch (err) {
      console.error('Submit work report error:', err);
      res.status(500).json({ error: 'Unable to submit work report.' });
    }
  }
);

multiUserRouter.get(
  '/api/admin/staff-ops',
  requireAuth,
  requireModulePermission('staff', 'view'),
  async (_req: AuthRequest, res) => {
    try {
      const [leaves, reports, staffUsers] = await Promise.all([
        db.select().from(staffLeaveRequests).orderBy(desc(staffLeaveRequests.id)),
        db.select().from(staffWorkReports).orderBy(desc(staffWorkReports.id)),
        db
          .select({
            id: users.id,
            userCode: users.userCode,
            username: users.username,
            fullName: users.fullName,
            email: users.email,
            role: users.role,
            department: users.department,
            designation: users.designation,
            assignedResponsibilities: users.assignedResponsibilities,
            status: users.status,
          })
          .from(users)
          .where(
            or(
              eq(users.role, 'staff'),
              eq(users.role, 'office_manager'),
              eq(users.role, 'admission_officer'),
              eq(users.role, 'accountant'),
              eq(users.role, 'exam_controller'),
              eq(users.role, 'district_coordinator')
            )
          ),
      ]);
      res.json({ leaves, reports, staffUsers });
    } catch (err) {
      console.error('Admin staff ops error:', err);
      res.status(500).json({ error: 'Unable to load staff operations.' });
    }
  }
);

multiUserRouter.patch(
  '/api/admin/staff-leaves/:id',
  requireAuth,
  requireModulePermission('staff', 'approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 20);
      const reviewNote = sanitizeText(req.body?.reviewNote || '', 300);
      if (!['approved', 'rejected', 'pending'].includes(status)) {
        return res.status(400).json({ error: 'Invalid leave status.' });
      }
      const updated = await db
        .update(staffLeaveRequests)
        .set({ status, reviewNote, reviewedBy: req.authUser!.email })
        .where(eq(staffLeaveRequests.id, id))
        .returning();
      if (updated.length === 0) return res.status(404).json({ error: 'Leave request not found.' });
      await recordAudit(req, `STAFF_LEAVE_${status.toUpperCase()}`, 'staff_leave', id, reviewNote);
      res.json({ leave: updated[0] });
    } catch (err) {
      console.error('Review leave error:', err);
      res.status(500).json({ error: 'Unable to update leave status.' });
    }
  }
);

multiUserRouter.patch(
  '/api/admin/staff-work-reports/:id',
  requireAuth,
  requireModulePermission('staff', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const updated = await db
        .update(staffWorkReports)
        .set({ status: 'reviewed', reviewedBy: req.authUser!.email })
        .where(eq(staffWorkReports.id, id))
        .returning();
      if (updated.length === 0) return res.status(404).json({ error: 'Work report not found.' });
      res.json({ report: updated[0] });
    } catch (err) {
      console.error('Review work report error:', err);
      res.status(500).json({ error: 'Unable to review work report.' });
    }
  }
);

// ==================== 6. ACCOUNTANT REFUNDS & FINANCIAL REPORTS ====================

multiUserRouter.get(
  '/api/accountant/refunds',
  requireAuth,
  requireModulePermission('refunds', 'view'),
  async (_req: AuthRequest, res) => {
    try {
      const rows = await db.select().from(refundRequests).orderBy(desc(refundRequests.id));
      res.json({ refunds: rows });
    } catch (err) {
      console.error('Fetch refunds error:', err);
      res.status(500).json({ error: 'Unable to load refund requests.' });
    }
  }
);

multiUserRouter.post(
  '/api/accountant/refunds',
  requireAuth,
  requireModulePermission('refunds', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const paymentId = Number(req.body?.paymentId);
      const amountInr = Number(req.body?.amountInr);
      const reason = sanitizeText(req.body?.reason, 400);
      if (!Number.isInteger(paymentId) || amountInr <= 0 || !reason) {
        return res.status(400).json({ error: 'Payment ID, refund amount, and reason are required.' });
      }

      const payRows = await db.select().from(payments).where(eq(payments.id, paymentId)).limit(1);
      if (payRows.length === 0) return res.status(404).json({ error: 'Payment receipt not found.' });
      const payment = payRows[0];
      if (amountInr > payment.amountInr) {
        return res.status(400).json({ error: `Refund cannot exceed original payment (INR ${payment.amountInr}).` });
      }

      const stRows = await db
        .select({ fullName: users.fullName })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .where(eq(students.id, payment.studentId))
        .limit(1);

      const refundNo = `RFD-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const inserted = await db
        .insert(refundRequests)
        .values({
          refundNo,
          paymentId: payment.id,
          studentId: payment.studentId,
          studentName: stRows[0]?.fullName || 'Student',
          receiptNo: payment.receiptNo,
          amountInr,
          reason,
          status: 'pending',
          requestedBy: req.authUser!.email,
        })
        .returning();

      await recordAudit(req, 'REFUND_REQUESTED', 'refund', refundNo, `Receipt=${payment.receiptNo}, INR ${amountInr}`);
      res.status(201).json({ refund: inserted[0] });
    } catch (err) {
      console.error('Create refund error:', err);
      res.status(500).json({ error: 'Unable to create refund request.' });
    }
  }
);

multiUserRouter.patch(
  '/api/accountant/refunds/:id',
  requireAuth,
  requireModulePermission('refunds', 'approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 30);
      if (!['pending', 'approved', 'processed', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Invalid refund status.' });
      }

      const existing = await db.select().from(refundRequests).where(eq(refundRequests.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Refund request not found.' });
      const refund = existing[0];

      if (status === 'processed' && refund.status !== 'processed') {
        const stRows = await db.select().from(students).where(eq(students.id, refund.studentId)).limit(1);
        if (stRows.length > 0) {
          await db
            .update(students)
            .set({ feePaid: Math.max(0, stRows[0].feePaid - refund.amountInr) })
            .where(eq(students.id, refund.studentId));
        }
      }

      const updated = await db
        .update(refundRequests)
        .set({
          status,
          processedBy: req.authUser!.email,
          processedAt: status === 'processed' ? new Date() : refund.processedAt,
        })
        .where(eq(refundRequests.id, id))
        .returning();

      await recordAudit(req, `REFUND_${status.toUpperCase()}`, 'refund', refund.refundNo, `INR ${refund.amountInr}`);
      res.json({ refund: updated[0] });
    } catch (err) {
      console.error('Refund status error:', err);
      res.status(500).json({ error: 'Unable to update refund request.' });
    }
  }
);

multiUserRouter.get(
  '/api/accountant/financial-report',
  requireAuth,
  requireModulePermission('reports', 'export'),
  async (_req: AuthRequest, res) => {
    try {
      const [allPayments, allStudents, allRefunds] = await Promise.all([
        db.select().from(payments).orderBy(desc(payments.id)),
        db
          .select({
            id: students.id,
            enrollmentNo: students.enrollmentNo,
            fullName: users.fullName,
            feeTotal: students.feeTotal,
            feePaid: students.feePaid,
            centreCode: students.centreCode,
          })
          .from(students)
          .innerJoin(users, eq(students.userId, users.id))
          .where(eq(students.isDeleted, false)),
        db.select().from(refundRequests).orderBy(desc(refundRequests.id)),
      ]);

      const totalCollected = allPayments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.amountInr, 0);
      const totalCommission = allPayments.filter((p) => p.status === 'paid').reduce((s, p) => s + p.commissionInr, 0);
      const totalPending = allStudents.reduce((s, st) => s + Math.max(0, st.feeTotal - st.feePaid), 0);
      const totalRefunded = allRefunds.filter((r) => r.status === 'processed').reduce((s, r) => s + r.amountInr, 0);

      const csvHeader = 'Receipt No,Payment Mode,Fee Type,Amount INR,Commission INR,Status,Paid At\n';
      const csvRows = allPayments
        .map((p) =>
          [
            p.receiptNo,
            `"${p.paymentMode.replace(/"/g, '""')}"`,
            `"${p.feeType.replace(/"/g, '""')}"`,
            p.amountInr,
            p.commissionInr,
            p.status,
            p.paidAt ? new Date(p.paidAt).toISOString().slice(0, 10) : '',
          ].join(',')
        )
        .join('\n');

      res.json({
        summary: { totalCollected, totalCommission, totalPending, totalRefunded, netRevenue: totalCollected - totalRefunded },
        paymentsCount: allPayments.length,
        refunds: allRefunds,
        csv: csvHeader + csvRows,
      });
    } catch (err) {
      console.error('Financial report error:', err);
      res.status(500).json({ error: 'Unable to generate financial report.' });
    }
  }
);

// ==================== 7. ADMISSION OFFICER FOLLOW-UPS ====================

multiUserRouter.get(
  '/api/admissions/follow-ups',
  requireAuth,
  requireModulePermission('admissions', 'view'),
  async (_req: AuthRequest, res) => {
    try {
      const rows = await db.select().from(admissionFollowUps).orderBy(desc(admissionFollowUps.id));
      res.json({ followUps: rows });
    } catch (err) {
      console.error('Fetch follow-ups error:', err);
      res.status(500).json({ error: 'Unable to load admission follow-ups.' });
    }
  }
);

multiUserRouter.post(
  '/api/admissions/follow-ups',
  requireAuth,
  requireModulePermission('admissions', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const applicantName = sanitizeText(req.body?.applicantName, 120);
      const contactPhone = sanitizeText(req.body?.contactPhone, 20);
      const followUpDate = sanitizeText(req.body?.followUpDate || new Date().toISOString().slice(0, 10), 20);
      const notes = sanitizeText(req.body?.notes, 500);
      const outcome = sanitizeText(req.body?.outcome || 'pending', 30);
      const applicationId = req.body?.applicationId ? Number(req.body.applicationId) : null;
      const enquiryId = req.body?.enquiryId ? Number(req.body.enquiryId) : null;

      if (!applicantName || !contactPhone || !notes) {
        return res.status(400).json({ error: 'Applicant name, phone, and follow-up notes are required.' });
      }
      const inserted = await db
        .insert(admissionFollowUps)
        .values({
          applicationId,
          enquiryId,
          officerUserId: req.authUser!.id,
          officerName: req.authUser!.fullName,
          applicantName,
          contactPhone,
          followUpDate,
          notes,
          outcome,
        })
        .returning();
      res.status(201).json({ followUp: inserted[0] });
    } catch (err) {
      console.error('Create follow-up error:', err);
      res.status(500).json({ error: 'Unable to save admission follow-up.' });
    }
  }
);

multiUserRouter.patch(
  '/api/admissions/follow-ups/:id',
  requireAuth,
  requireModulePermission('admissions', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const outcome = sanitizeText(req.body?.outcome || 'pending', 30);
      const notes = req.body?.notes ? sanitizeText(req.body.notes, 500) : undefined;
      const existing = await db.select().from(admissionFollowUps).where(eq(admissionFollowUps.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Follow-up record not found.' });
      const updated = await db
        .update(admissionFollowUps)
        .set({ outcome, notes: notes ?? existing[0].notes })
        .where(eq(admissionFollowUps.id, id))
        .returning();
      res.json({ followUp: updated[0] });
    } catch (err) {
      console.error('Update follow-up error:', err);
      res.status(500).json({ error: 'Unable to update follow-up.' });
    }
  }
);
