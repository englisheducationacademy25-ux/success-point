import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  applications,
  auditLogs,
  brandingAssets,
  certificates,
  cmsContentVersions,
  courses,
  databaseBackups,
  deletedRecordsArchive,
  districts,
  documentTemplates,
  examsAndResults,
  franchises,
  idSequences,
  loginAttempts,
  migrationCertificates,
  notifications,
  passwordResetHistory,
  passwordResetOtps,
  payments,
  siteSettings,
  students,
  testimonials,
  userSessions,
  users,
  type SubjectMarkItem,
} from '../db/schema.ts';
import {
  clearAuthCookies,
  decryptBackupPayload,
  encryptBackupPayload,
  hashPassword,
  isPasswordInHistory,
  isStrongPassword,
  isValidEmail,
  rateLimit,
  sanitizeText,
  sha256Hex,
  validatePasswordPolicy,
  validateUploadedDataUri,
} from '../lib/security.ts';
import {
  getConfiguredInactivityMinutes,
  invalidateSecurityPolicyCache,
  requireAuth,
  requireModulePermission,
  requirePermission,
  requireRole,
  type AuthRequest,
} from '../middleware/auth.ts';

export const advancedRouter = Router();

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
    console.error('Audit log insert failed:', err);
  }
}

export async function generateNextStudentId(districtName: string, centreCode = 'DHB-HQ'): Promise<{
  studentId: string;
  registrationNo: string;
  admissionNo: string;
  session: string;
}> {
  const policyRow = await db.select().from(siteSettings).where(eq(siteSettings.key, 'security_policy')).limit(1);
  const policy = (policyRow[0]?.value ?? {}) as Record<string, unknown>;
  const session = String(policy.academicSession || '2026-27');
  const year = new Date().getFullYear().toString();
  const distCode = (districtName || 'DHB').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'DHB';
  const prefix = `SPI/${distCode}/${year}`;

  const existing = await db.select().from(idSequences).where(eq(idSequences.prefix, prefix)).limit(1);
  let nextSeq = 1;
  if (existing.length === 0) {
    await db.insert(idSequences).values({ prefix, lastSeq: 1 });
  } else {
    nextSeq = existing[0].lastSeq + 1;
    await db
      .update(idSequences)
      .set({ lastSeq: nextSeq, updatedAt: new Date() })
      .where(eq(idSequences.id, existing[0].id));
  }

  const padded = String(nextSeq).padStart(5, '0');
  const studentId = `${prefix}/${padded}`;
  const cleanCentre = centreCode.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || distCode;
  return {
    studentId,
    registrationNo: `REG-${cleanCentre}-${year}-${padded}`,
    admissionNo: `ADM-${year}-${padded}`,
    session,
  };
}

function computeGrade(percentage: number, passedAllSubjects: boolean): { grade: string; status: string } {
  if (!passedAllSubjects || percentage < 40) return { grade: 'F', status: 'failed' };
  if (percentage >= 85) return { grade: 'A+', status: 'passed' };
  if (percentage >= 75) return { grade: 'A', status: 'passed' };
  if (percentage >= 60) return { grade: 'B+', status: 'passed' };
  if (percentage >= 50) return { grade: 'B', status: 'passed' };
  return { grade: 'C', status: 'passed' };
}

// ==================== 1. SESSION MANAGEMENT & PASSWORD RESET ====================

advancedRouter.get('/api/auth/heartbeat', requireAuth, async (req: AuthRequest, res) => {
  const timeoutMins = await getConfiguredInactivityMinutes();
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.json({
    ok: true,
    inactivityTimeoutMinutes: timeoutMins,
    sessionId: req.sessionId || '',
    role: req.authUser!.role,
  });
});

advancedRouter.post('/api/auth/extend-session', requireAuth, async (req: AuthRequest, res) => {
  if (req.sessionId && !req.sessionId.startsWith('firebase_')) {
    await db
      .update(userSessions)
      .set({ lastActivityAt: new Date() })
      .where(eq(userSessions.sessionId, req.sessionId));
  }
  const timeoutMins = await getConfiguredInactivityMinutes();
  res.json({ ok: true, inactivityTimeoutMinutes: timeoutMins });
});

advancedRouter.post('/api/auth/logout', requireAuth, async (req: AuthRequest, res) => {
  if (req.sessionId && !req.sessionId.startsWith('firebase_')) {
    await db
      .update(userSessions)
      .set({ isActive: false, revokedAt: new Date(), revokedReason: 'manual_logout' })
      .where(eq(userSessions.sessionId, req.sessionId));
  }
  await recordAudit(req, 'USER_LOGOUT', 'session', req.sessionId || '', 'Manual logout');
  clearAuthCookies(res, req);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ message: 'Signed out and server session revoked.' });
});

advancedRouter.post('/api/auth/logout-all', requireAuth, async (req: AuthRequest, res) => {
  await db
    .update(userSessions)
    .set({ isActive: false, revokedAt: new Date(), revokedReason: 'logout_all_devices' })
    .where(and(eq(userSessions.userId, req.authUser!.id), eq(userSessions.isActive, true)));
  await recordAudit(req, 'LOGOUT_ALL_DEVICES', 'user', req.authUser!.id, 'Revoked all active device sessions');
  clearAuthCookies(res, req);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ message: 'All active sessions on every device have been terminated.' });
});

advancedRouter.get('/api/auth/sessions', requireAuth, async (req: AuthRequest, res) => {
  const rows = await db
    .select({
      id: userSessions.id,
      sessionId: userSessions.sessionId,
      ipAddress: userSessions.ipAddress,
      userAgent: userSessions.userAgent,
      isActive: userSessions.isActive,
      lastActivityAt: userSessions.lastActivityAt,
      createdAt: userSessions.createdAt,
    })
    .from(userSessions)
    .where(and(eq(userSessions.userId, req.authUser!.id), eq(userSessions.isActive, true)))
    .orderBy(desc(userSessions.lastActivityAt));
  res.json({ sessions: rows, currentSessionId: req.sessionId });
});

advancedRouter.post('/api/auth/password-reset/request', rateLimit('pw_reset_req', 8, 60_000), async (req, res) => {
  try {
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.email, 160);
    if (!rawIdentifier) {
      return res.status(400).json({ error: 'Please enter your registered email, username, or User ID.' });
    }
    const lowerId = rawIdentifier.toLowerCase();
    const found = await db
      .select({ id: users.id, email: users.email, status: users.status })
      .from(users)
      .where(
        or(
          eq(users.email, lowerId),
          ilike(users.username, lowerId),
          ilike(users.userCode, rawIdentifier.toUpperCase())
        )
      )
      .limit(1);
    if (found.length === 0) {
      return res.json({ message: 'If this account is registered, a verification OTP has been generated.' });
    }
    if (found[0].status === 'suspended' || found[0].status === 'inactive') {
      return res.status(403).json({ error: 'Account is inactive or suspended. Contact Head Office.' });
    }
    const otp = String(crypto.randomInt(100000, 999999));
    await db.insert(passwordResetOtps).values({
      email: found[0].email,
      otpHash: sha256Hex(otp),
      expiresAt: new Date(Date.now() + 10 * 60_000),
    });
    res.json({
      message: 'Verification OTP generated (valid for 10 minutes).',
      resolvedEmail: found[0].email,
      ...(process.env.NODE_ENV !== 'production' ? { previewOtpHint: otp } : {}),
    });
  } catch (err) {
    console.error('Password reset request error:', err);
    res.status(500).json({ error: 'Unable to initiate password reset.' });
  }
});

advancedRouter.post('/api/auth/password-reset/confirm', rateLimit('pw_reset_conf', 10, 60_000), async (req, res) => {
  try {
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.email, 160);
    const otp = sanitizeText(req.body?.otp, 10);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!rawIdentifier || !otp) {
      return res.status(400).json({ error: 'Account identifier and 6-digit OTP are required.' });
    }
    const policyCheck = validatePasswordPolicy(newPassword);
    if (!policyCheck.valid) {
      return res.status(400).json({ error: policyCheck.errors[0] || 'Password does not meet 12-character complexity rules.' });
    }

    const lowerId = rawIdentifier.toLowerCase();
    const userRows = await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, lowerId),
          ilike(users.username, lowerId),
          ilike(users.userCode, rawIdentifier.toUpperCase())
        )
      )
      .limit(1);
    if (userRows.length === 0) return res.status(404).json({ error: 'Account not found.' });
    const targetUser = userRows[0];

    const otpRows = await db
      .select()
      .from(passwordResetOtps)
      .where(and(eq(passwordResetOtps.email, targetUser.email), eq(passwordResetOtps.used, false)))
      .orderBy(desc(passwordResetOtps.id))
      .limit(1);

    if (otpRows.length === 0 || otpRows[0].expiresAt < new Date()) {
      return res.status(400).json({ error: 'OTP expired or invalid.' });
    }
    if (otpRows[0].otpHash !== sha256Hex(otp)) {
      const nextAttempts = otpRows[0].attempts + 1;
      await db
        .update(passwordResetOtps)
        .set({ attempts: nextAttempts, used: nextAttempts >= 5 })
        .where(eq(passwordResetOtps.id, otpRows[0].id));
      return res.status(400).json({ error: 'Incorrect verification OTP.' });
    }

    const prevHistory = Array.isArray(targetUser.passwordHistory) ? targetUser.passwordHistory : [];
    if (await isPasswordInHistory(newPassword, prevHistory)) {
      return res.status(400).json({ error: 'You cannot reuse any of your last 5 passwords.' });
    }

    await db.update(passwordResetOtps).set({ used: true }).where(eq(passwordResetOtps.id, otpRows[0].id));
    const newHash = await hashPassword(newPassword);
    const updatedHistory = [...prevHistory, newHash].slice(-5);

    await db
      .update(users)
      .set({
        passwordHash: newHash,
        passwordHistory: updatedHistory,
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      })
      .where(eq(users.id, targetUser.id));

    await db
      .update(userSessions)
      .set({ isActive: false, revokedAt: new Date(), revokedReason: 'password_reset' })
      .where(eq(userSessions.userId, targetUser.id));

    await db.insert(passwordResetHistory).values({
      targetUserId: targetUser.id,
      targetEmail: targetUser.email,
      targetUserCode: targetUser.userCode,
      resetType: 'self_otp',
      performedBy: targetUser.email,
      ipAddress: req.ip || req.socket.remoteAddress || '',
      notes: 'Self-service password reset via verified OTP',
    });

    await db.insert(auditLogs).values({
      actorUserId: targetUser.id,
      actorEmail: targetUser.email,
      action: 'PASSWORD_RESET_OTP',
      entityType: 'user',
      entityId: String(targetUser.id),
      details: 'Argon2id password reset completed via verified OTP and prior sessions revoked.',
    });

    res.json({ message: 'Password updated successfully. Please sign in with your new password.' });
  } catch (err) {
    console.error('Password reset confirm error:', err);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

// ==================== 2. PUBLIC BRANDING, TEMPLATES & UNIVERSAL QR VERIFICATION ====================

advancedRouter.get('/api/branding', async (_req, res) => {
  try {
    const [assets, templates] = await Promise.all([
      db.select().from(brandingAssets).orderBy(brandingAssets.id),
      db.select().from(documentTemplates).orderBy(documentTemplates.id),
    ]);
    res.json({ assets, templates });
  } catch (err) {
    console.error('Branding fetch error:', err);
    res.status(500).json({ error: 'Failed to load branding library.' });
  }
});

advancedRouter.get('/api/verify/:code', async (req, res) => {
  try {
    const code = sanitizeText(req.params.code, 80).toUpperCase();
    if (!code) return res.status(400).json({ error: 'Verification code is required.' });

    // 1. Check Certificates
    const certRows = await db
      .select()
      .from(certificates)
      .where(or(eq(certificates.certificateNo, code), eq(certificates.verificationHash, code)))
      .limit(1);
    if (certRows.length > 0) {
      const c = certRows[0];
      return res.json({
        type: c.documentType || 'Certificate',
        verified: c.status === 'issued',
        status: c.status,
        record: {
          certificateNo: c.certificateNo,
          verificationHash: c.verificationHash,
          documentType: c.documentType,
          studentName: c.studentName,
          courseTitle: c.courseTitle,
          grade: c.grade,
          issueDate: c.issueDate,
          authorizedSignatory: c.authorizedSignatory,
          legalAuthorityNote: c.legalAuthorityNote,
          status: c.status,
          isSample: c.isSample,
        },
      });
    }

    // 2. Check Marksheets
    const mksRows = await db
      .select({
        exam: examsAndResults,
        student: students,
        user: users,
        course: courses,
      })
      .from(examsAndResults)
      .innerJoin(students, eq(examsAndResults.studentId, students.id))
      .innerJoin(users, eq(students.userId, users.id))
      .innerJoin(courses, eq(examsAndResults.courseId, courses.id))
      .where(
        or(
          eq(examsAndResults.marksheetNo, code),
          eq(examsAndResults.marksheetVerificationHash, code),
          eq(examsAndResults.admitCardCode, code)
        )
      )
      .limit(1);
    if (mksRows.length > 0) {
      const r = mksRows[0];
      const isAdmit = r.exam.admitCardCode.toUpperCase() === code;
      return res.json({
        type: isAdmit ? 'Admit Card' : 'Academic Marksheet',
        verified: isAdmit ? r.exam.admitApproved : r.exam.resultApproved,
        status: isAdmit ? (r.exam.admitApproved ? 'approved' : 'pending') : r.exam.resultStatus,
        record: {
          certificateNo: isAdmit ? r.exam.admitCardCode : r.exam.marksheetNo,
          verificationHash: isAdmit ? r.exam.admitCardCode : r.exam.marksheetVerificationHash,
          studentName: r.user.fullName,
          studentId: r.student.enrollmentNo,
          courseTitle: r.course.title,
          examName: r.exam.examName,
          grade: r.exam.grade,
          percentage: r.exam.percentage,
          issueDate: r.exam.issuedDate || r.exam.examDate,
          status: isAdmit ? (r.exam.admitApproved ? 'approved' : 'pending') : r.exam.resultStatus,
          isSample: r.exam.isSample,
        },
      });
    }

    // 3. Check Migration Certificates
    const migRows = await db
      .select()
      .from(migrationCertificates)
      .where(or(eq(migrationCertificates.migrationNo, code), eq(migrationCertificates.verificationHash, code)))
      .limit(1);
    if (migRows.length > 0) {
      const m = migRows[0];
      return res.json({
        type: m.legalMode === 'awarding_body_referral' ? 'Migration Referral Document' : 'Migration Certificate',
        verified: m.status === 'issued',
        status: m.status,
        record: {
          certificateNo: m.migrationNo,
          verificationHash: m.verificationHash,
          studentName: m.studentName,
          studentId: m.studentCode,
          courseTitle: m.courseTitle,
          grade: m.legalMode === 'direct_issue' ? 'Direct Issue' : 'University Referral',
          issueDate: m.issueDate || 'Pending',
          status: m.status,
          isSample: m.isSample,
        },
      });
    }

    // 4. Check Student ID
    const stuRows = await db
      .select({ student: students, user: users, course: courses })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .innerJoin(courses, eq(students.courseId, courses.id))
      .where(or(eq(students.enrollmentNo, code), eq(students.registrationNo, code)))
      .limit(1);
    if (stuRows.length > 0) {
      const s = stuRows[0];
      return res.json({
        type: 'Student Identity Card',
        verified: s.student.status === 'active' && !s.student.isDeleted,
        status: s.student.status,
        record: {
          certificateNo: s.student.enrollmentNo,
          verificationHash: s.student.registrationNo,
          studentName: s.user.fullName,
          courseTitle: s.course.title,
          grade: `Session ${s.student.academicSession}`,
          issueDate: s.student.admissionDate,
          status: s.student.status,
        },
      });
    }

    return res.status(404).json({ error: `No official record found matching code "${code}".` });
  } catch (err) {
    console.error('Universal verify error:', err);
    res.status(500).json({ error: 'Verification lookup failed.' });
  }
});

// ==================== 3. STUDENT MIGRATION REQUESTS ====================

advancedRouter.get('/api/student/migrations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const myStudents = await db.select().from(students).where(eq(students.userId, req.authUser!.id));
    const ids = myStudents.map((s) => s.id);
    if (ids.length === 0) return res.json({ migrations: [] });
    const allMigs = await db.select().from(migrationCertificates).orderBy(desc(migrationCertificates.id));
    res.json({ migrations: allMigs.filter((m) => ids.includes(m.studentId)) });
  } catch (err) {
    console.error('Student migrations fetch error:', err);
    res.status(500).json({ error: 'Unable to load migration requests.' });
  }
});

advancedRouter.post('/api/student/migrations', requireAuth, async (req: AuthRequest, res) => {
  try {
    const studentId = Number(req.body?.studentId);
    const lastExamDetails = sanitizeText(req.body?.lastExamDetails, 240);
    const legalMode = req.body?.legalMode === 'awarding_body_referral' ? 'awarding_body_referral' : 'direct_issue';
    if (!Number.isInteger(studentId) || !lastExamDetails) {
      return res.status(400).json({ error: 'Enrollment and last examination details are required.' });
    }
    const found = await db
      .select({ student: students, user: users, course: courses })
      .from(students)
      .innerJoin(users, eq(students.userId, users.id))
      .innerJoin(courses, eq(students.courseId, courses.id))
      .where(and(eq(students.id, studentId), eq(students.userId, req.authUser!.id)))
      .limit(1);
    if (found.length === 0) return res.status(404).json({ error: 'Student enrollment not found.' });

    const { student, user, course } = found[0];
    const feeCleared = student.feePaid >= student.feeTotal;
    const migrationNo = `SPI-MIG-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
    const verificationHash = `MIG-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const inserted = await db
      .insert(migrationCertificates)
      .values({
        migrationNo,
        verificationHash,
        studentId: student.id,
        studentName: user.fullName,
        fatherName: student.fatherName,
        studentCode: student.enrollmentNo,
        registrationNo: student.registrationNo || student.enrollmentNo,
        courseTitle: course.title,
        academicSession: student.academicSession,
        lastExamDetails,
        legalMode,
        feeCleared,
        documentVerified: false,
        status: 'pending',
        remarks: feeCleared
          ? 'Application submitted; queued for document & controller approval.'
          : 'Application submitted; pending fee clearance verification.',
      })
      .returning();

    await recordAudit(req, 'MIGRATION_APPLIED', 'migration', migrationNo, `Student ${student.enrollmentNo}`);
    res.status(201).json({ migration: inserted[0] });
  } catch (err) {
    console.error('Migration apply error:', err);
    res.status(500).json({ error: 'Unable to submit migration request.' });
  }
});

// ==================== 4. ADMIN CMS, BRANDING, TEMPLATES & SECURITY ====================

advancedRouter.put(
  '/api/admin/branding/:slot',
  requireAuth,
  requireModulePermission('branding', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const slot = sanitizeText(req.params.slot, 50);
      const label = sanitizeText(req.body?.label || slot, 120);
      const rawUri = typeof req.body?.dataUri === 'string' ? req.body.dataUri.trim() : '';
      const dataUri = rawUri.startsWith('/src/assets/') ? rawUri : validateUploadedDataUri(rawUri);
      if (!dataUri) return res.status(400).json({ error: 'Valid image data URI is required.' });
      const mimeMatch = dataUri.match(/^data:([^;]+);/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

      const prev = await db.select().from(brandingAssets).where(eq(brandingAssets.slot, slot)).limit(1);
      const upserted = await db
        .insert(brandingAssets)
        .values({ slot, label, mimeType, dataUri, updatedBy: req.authUser!.email })
        .onConflictDoUpdate({
          target: brandingAssets.slot,
          set: { label, mimeType, dataUri, updatedBy: req.authUser!.email, updatedAt: new Date() },
        })
        .returning();

      await recordAudit(
        req,
        'BRANDING_UPDATED',
        'branding_asset',
        slot,
        `Updated logo/asset slot ${slot}`,
        prev[0]?.mimeType || '',
        mimeType
      );
      res.json({ asset: upserted[0] });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to update branding asset.';
      res.status(400).json({ error: msg });
    }
  }
);

advancedRouter.put(
  '/api/admin/templates/:templateType',
  requireAuth,
  requireModulePermission('templates', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const templateType = sanitizeText(req.params.templateType, 40);
      const b = req.body ?? {};
      const updated = await db
        .insert(documentTemplates)
        .values({
          templateType,
          title: sanitizeText(b.title || templateType, 140),
          paperSize: b.paperSize === 'CR80' ? 'CR80' : 'A4',
          orientation: b.orientation === 'landscape' ? 'landscape' : 'portrait',
          accentColor: sanitizeText(b.accentColor || '#1D4ED8', 20),
          borderColor: sanitizeText(b.borderColor || '#0B1E3D', 20),
          fontFamily: ['helvetica', 'times', 'courier'].includes(b.fontFamily) ? b.fontFamily : 'helvetica',
          headerText: sanitizeText(b.headerText || 'SUCCESS POINT EDUCATIONAL INSTITUTE', 200),
          footerText: sanitizeText(b.footerText || '', 300),
          signatoryTitle: sanitizeText(b.signatoryTitle || 'Authorized Signatory', 120),
          showQr: b.showQr !== false,
          showSeal: b.showSeal !== false,
          showSignature: b.showSignature !== false,
        })
        .onConflictDoUpdate({
          target: documentTemplates.templateType,
          set: {
            title: sanitizeText(b.title || templateType, 140),
            paperSize: b.paperSize === 'CR80' ? 'CR80' : 'A4',
            orientation: b.orientation === 'landscape' ? 'landscape' : 'portrait',
            accentColor: sanitizeText(b.accentColor || '#1D4ED8', 20),
            borderColor: sanitizeText(b.borderColor || '#0B1E3D', 20),
            fontFamily: ['helvetica', 'times', 'courier'].includes(b.fontFamily) ? b.fontFamily : 'helvetica',
            headerText: sanitizeText(b.headerText || 'SUCCESS POINT EDUCATIONAL INSTITUTE', 200),
            footerText: sanitizeText(b.footerText || '', 300),
            signatoryTitle: sanitizeText(b.signatoryTitle || 'Authorized Signatory', 120),
            showQr: b.showQr !== false,
            showSeal: b.showSeal !== false,
            showSignature: b.showSignature !== false,
            updatedAt: new Date(),
          },
        })
        .returning();

      await recordAudit(req, 'TEMPLATE_UPDATED', 'document_template', templateType, `Paper: ${updated[0].paperSize}, Orientation: ${updated[0].orientation}`);
      res.json({ template: updated[0] });
    } catch (err) {
      console.error('Template update error:', err);
      res.status(500).json({ error: 'Unable to update document template.' });
    }
  }
);

advancedRouter.patch(
  '/api/admin/cms',
  requireAuth,
  requireModulePermission('cms', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const sectionKey = sanitizeText(req.body?.sectionKey, 60);
      const payload = (req.body?.data ?? {}) as Record<string, unknown>;
      const summary = sanitizeText(req.body?.summary || `Updated ${sectionKey}`, 200);
      const allowedKeys = ['cms_content', 'theme_config', 'seo_config', 'legal_pages', 'whatsapp_config', 'institution_profile'];
      if (!allowedKeys.includes(sectionKey)) {
        return res.status(400).json({ error: 'Invalid CMS section key.' });
      }

      const prevRow = await db.select().from(siteSettings).where(eq(siteSettings.key, sectionKey)).limit(1);
      const sanitizedData: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(payload)) {
        if (typeof v === 'string') sanitizedData[k] = sanitizeText(v, 1800);
        else if (typeof v === 'number' || typeof v === 'boolean' || Array.isArray(v)) sanitizedData[k] = v;
      }

      await db
        .insert(siteSettings)
        .values({ key: sectionKey, value: sanitizedData })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: sanitizedData, updatedAt: new Date() },
        });

      const prevVersions = await db
        .select()
        .from(cmsContentVersions)
        .where(eq(cmsContentVersions.sectionKey, sectionKey))
        .orderBy(desc(cmsContentVersions.versionNo))
        .limit(1);
      const nextVersion = (prevVersions[0]?.versionNo ?? 0) + 1;

      const versionRow = await db
        .insert(cmsContentVersions)
        .values({
          sectionKey,
          versionNo: nextVersion,
          data: sanitizedData,
          summary,
          publishedBy: req.authUser!.email,
        })
        .returning();

      await recordAudit(
        req,
        sectionKey === 'whatsapp_config' ? 'WHATSAPP_SETTINGS_UPDATED' : 'CMS_PUBLISHED',
        'cms',
        sectionKey,
        `${summary} (v${nextVersion})`,
        JSON.stringify(prevRow[0]?.value ?? {}).slice(0, 300),
        JSON.stringify(sanitizedData).slice(0, 300)
      );

      res.json({ data: sanitizedData, version: versionRow[0] });
    } catch (err) {
      console.error('CMS update error:', err);
      res.status(500).json({ error: 'Unable to publish CMS update.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/cms/restore/:versionId',
  requireAuth,
  requireModulePermission('cms', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const versionId = Number(req.params.versionId);
      const vRows = await db.select().from(cmsContentVersions).where(eq(cmsContentVersions.id, versionId)).limit(1);
      if (vRows.length === 0) return res.status(404).json({ error: 'CMS version not found.' });
      const target = vRows[0];

      await db
        .insert(siteSettings)
        .values({ key: target.sectionKey, value: target.data })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: target.data, updatedAt: new Date() },
        });

      await recordAudit(req, 'CMS_VERSION_RESTORED', 'cms', target.sectionKey, `Restored v${target.versionNo}`);
      res.json({ message: `Restored ${target.sectionKey} to version ${target.versionNo}.`, data: target.data });
    } catch (err) {
      console.error('CMS restore error:', err);
      res.status(500).json({ error: 'Unable to restore CMS version.' });
    }
  }
);

advancedRouter.post('/api/admin/testimonials', requireAuth, requireModulePermission('cms', 'edit'), async (req: AuthRequest, res) => {
  try {
    const studentName = sanitizeText(req.body?.studentName, 120);
    const courseTitle = sanitizeText(req.body?.courseTitle, 160);
    const districtName = sanitizeText(req.body?.districtName || 'Dhubri', 80);
    const quote = sanitizeText(req.body?.quote, 500);
    if (!studentName || !courseTitle || !quote) {
      return res.status(400).json({ error: 'Student name, course, and quote are required.' });
    }
    const inserted = await db
      .insert(testimonials)
      .values({ studentName, courseTitle, districtName, quote, rating: 5 })
      .returning();
    await recordAudit(req, 'TESTIMONIAL_ADDED', 'testimonial', inserted[0].id, studentName);
    res.status(201).json({ testimonial: inserted[0] });
  } catch (err) {
    console.error('Testimonial add error:', err);
    res.status(500).json({ error: 'Unable to add testimonial.' });
  }
});

advancedRouter.delete('/api/admin/testimonials/:id', requireAuth, requireModulePermission('cms', 'edit'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.delete(testimonials).where(eq(testimonials.id, id));
    await recordAudit(req, 'TESTIMONIAL_DELETED', 'testimonial', id);
    res.json({ message: 'Testimonial removed.' });
  } catch (err) {
    console.error('Testimonial delete error:', err);
    res.status(500).json({ error: 'Unable to remove testimonial.' });
  }
});

advancedRouter.patch('/api/admin/courses/:id', requireAuth, requireModulePermission('courses', 'edit'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const existing = await db.select().from(courses).where(eq(courses.id, id)).limit(1);
    if (existing.length === 0) return res.status(404).json({ error: 'Course not found.' });
    const b = req.body ?? {};
    const updated = await db
      .update(courses)
      .set({
        title: b.title ? sanitizeText(b.title, 160) : existing[0].title,
        category: b.category ? sanitizeText(b.category, 80) : existing[0].category,
        duration: b.duration ? sanitizeText(b.duration, 80) : existing[0].duration,
        feesInr: b.feesInr !== undefined ? Number(b.feesInr) : existing[0].feesInr,
        mode: b.mode ? sanitizeText(b.mode, 30) : existing[0].mode,
        description: b.description ? sanitizeText(b.description, 1000) : existing[0].description,
      })
      .where(eq(courses.id, id))
      .returning();
    await recordAudit(
      req,
      'COURSE_UPDATED',
      'course',
      id,
      `Updated ${updated[0].title}`,
      `fees=${existing[0].feesInr}`,
      `fees=${updated[0].feesInr}`
    );
    res.json({ course: updated[0] });
  } catch (err) {
    console.error('Course edit error:', err);
    res.status(500).json({ error: 'Failed to update course.' });
  }
});

// ==================== 5. SECURITY POLICY, SESSIONS & LOGIN MONITOR ====================

advancedRouter.patch(
  '/api/admin/security/policy',
  requireAuth,
  requireRole(['super_admin', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const policy = {
        inactivityTimeoutMinutes: Math.max(2, Math.min(240, Number(b.inactivityTimeoutMinutes ?? 10))),
        warningBeforeSeconds: Math.max(15, Math.min(180, Number(b.warningBeforeSeconds ?? 60))),
        maxFailedLoginAttempts: Math.max(3, Math.min(15, Number(b.maxFailedLoginAttempts ?? 5))),
        lockoutDurationMinutes: Math.max(5, Math.min(120, Number(b.lockoutDurationMinutes ?? 15))),
        enforceAdmin2FA: b.enforceAdmin2FA !== false,
        idFormatPattern: sanitizeText(b.idFormatPattern || 'SPI/{DIST}/{YEAR}/{SEQ5}', 60),
        academicSession: sanitizeText(b.academicSession || '2026-27', 20),
      };
      await db
        .insert(siteSettings)
        .values({ key: 'security_policy', value: policy })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: policy, updatedAt: new Date() },
        });
      invalidateSecurityPolicyCache();
      await recordAudit(req, 'SECURITY_POLICY_UPDATED', 'site_settings', 'security_policy', `Timeout=${policy.inactivityTimeoutMinutes}m, ID=${policy.idFormatPattern}`);
      res.json({ policy });
    } catch (err) {
      console.error('Security policy error:', err);
      res.status(500).json({ error: 'Failed to update security policy.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/security/terminate-all-sessions',
  requireAuth,
  requireRole(['super_admin', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const keepCurrent = Boolean(req.body?.keepCurrent);
      const active = await db.select().from(userSessions).where(eq(userSessions.isActive, true));
      for (const s of active) {
        if (keepCurrent && s.sessionId === req.sessionId) continue;
        await db
          .update(userSessions)
          .set({ isActive: false, revokedAt: new Date(), revokedReason: 'admin_terminated_all' })
          .where(eq(userSessions.id, s.id));
      }
      await recordAudit(req, 'ADMIN_TERMINATED_ALL_SESSIONS', 'security', 'all', `Terminated active sessions (keepCurrent=${keepCurrent})`);
      res.json({ message: 'All active user sessions have been terminated.' });
    } catch (err) {
      console.error('Terminate sessions error:', err);
      res.status(500).json({ error: 'Failed to terminate active sessions.' });
    }
  }
);

// ==================== 6. EXAMS, BULK ADMIT CARDS, MARKSHEETS, MIGRATIONS & CERTIFICATES ====================

advancedRouter.post(
  '/api/admin/students/reprint-id/:id',
  requireAuth,
  requireModulePermission('id_cards', 'print'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const found = await db.select().from(students).where(eq(students.id, id)).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Student not found.' });
      const nextCount = found[0].idGenerationCount + 1;
      const updated = await db
        .update(students)
        .set({ idGenerationCount: nextCount, idCardIssued: true })
        .where(eq(students.id, id))
        .returning();
      await recordAudit(req, 'STUDENT_ID_REPRINTED', 'student', found[0].enrollmentNo, `Print count #${nextCount}`);
      res.json({ student: updated[0] });
    } catch (err) {
      console.error('ID reprint error:', err);
      res.status(500).json({ error: 'Failed to log ID reprint.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/exams',
  requireAuth,
  requireModulePermission('exams', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const courseId = Number(b.courseId);
      const studentId = b.studentId ? Number(b.studentId) : null; // null = bulk generate for all active students in course
      const examName = sanitizeText(b.examName, 160);
      const examDate = sanitizeText(b.examDate, 20);
      const examTiming = sanitizeText(b.examTiming || '10:00 AM – 01:00 PM IST', 60);
      const examCenter = sanitizeText(b.examCenter || 'Dhubri Head Office — Exam Hall', 160);
      const academicSession = sanitizeText(b.academicSession || '2026-27', 20);
      const admitApproved = b.admitApproved !== false;
      const subjects: SubjectMarkItem[] = Array.isArray(b.subjects) && b.subjects.length > 0
        ? b.subjects.map((sub: Record<string, unknown>) => ({
            name: sanitizeText(sub.name, 100) || 'Theory Paper',
            maxMarks: Math.max(1, Number(sub.maxMarks || 100)),
            passingMarks: Math.max(1, Number(sub.passingMarks || 40)),
            obtainedMarks: 0,
          }))
        : [
            { name: 'Paper I: Core Theory', maxMarks: 50, passingMarks: 20, obtainedMarks: 0 },
            { name: 'Paper II: Practical & Lab Evaluation', maxMarks: 50, passingMarks: 20, obtainedMarks: 0 },
          ];

      if (!Number.isInteger(courseId) || !examName || !examDate) {
        return res.status(400).json({ error: 'Course, exam name, and exam date are required.' });
      }

      const targetStudents = studentId
        ? await db.select().from(students).where(and(eq(students.id, studentId), eq(students.isDeleted, false)))
        : await db.select().from(students).where(and(eq(students.courseId, courseId), eq(students.isDeleted, false)));

      if (targetStudents.length === 0) {
        return res.status(404).json({ error: 'No active enrolled students found for the selected course.' });
      }

      const totalMax = subjects.reduce((s, sub) => s + sub.maxMarks, 0);
      const totalPassing = subjects.reduce((s, sub) => s + sub.passingMarks, 0);
      const created = [];

      for (const stu of targetStudents) {
        const rollNumber = `ROLL-${new Date().getFullYear()}-${crypto.randomInt(10000, 99999)}`;
        const admitCardCode = `ADMIT-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
        const row = await db
          .insert(examsAndResults)
          .values({
            studentId: stu.id,
            courseId,
            examName,
            academicSession,
            examDate,
            examTiming,
            examCenter,
            rollNumber,
            subjects,
            maxMarks: totalMax,
            passingMarks: totalPassing,
            obtainedMarks: 0,
            percentage: 0,
            grade: 'Pending',
            resultStatus: 'scheduled',
            admitApproved,
            resultApproved: false,
            admitCardCode,
          })
          .returning();
        created.push(row[0]);
      }

      await recordAudit(req, 'EXAM_AND_ADMIT_GENERATED', 'exam', `${created.length} records`, `${examName} (${examDate})`);
      res.status(201).json({ exams: created, count: created.length });
    } catch (err) {
      console.error('Exam create error:', err);
      res.status(500).json({ error: 'Unable to schedule exam and generate admit cards.' });
    }
  }
);

advancedRouter.patch(
  '/api/admin/exams/:id/approve-admit',
  requireAuth,
  requireModulePermission('admit_cards', 'approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const admitApproved = Boolean(req.body?.admitApproved);
      const updated = await db
        .update(examsAndResults)
        .set({ admitApproved })
        .where(eq(examsAndResults.id, id))
        .returning();
      if (updated.length === 0) return res.status(404).json({ error: 'Exam record not found.' });
      await recordAudit(req, admitApproved ? 'ADMIT_CARD_APPROVED' : 'ADMIT_CARD_HELD', 'exam', id);
      res.json({ exam: updated[0] });
    } catch (err) {
      console.error('Admit approve error:', err);
      res.status(500).json({ error: 'Failed to update admit card approval.' });
    }
  }
);

advancedRouter.patch(
  '/api/admin/exams/:id/marks',
  requireAuth,
  requireModulePermission('marksheets', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const found = await db.select().from(examsAndResults).where(eq(examsAndResults.id, id)).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Examination record not found.' });
      const prev = found[0];

      const incomingSubjects = Array.isArray(req.body?.subjects) ? req.body.subjects : prev.subjects;
      const normalizedSubjects: SubjectMarkItem[] = (incomingSubjects as Array<Record<string, unknown>>).map((s) => ({
        name: sanitizeText(s.name, 100) || 'Subject',
        maxMarks: Math.max(1, Number(s.maxMarks || 100)),
        passingMarks: Math.max(0, Number(s.passingMarks || 40)),
        obtainedMarks: Math.max(0, Math.min(Number(s.maxMarks || 100), Number(s.obtainedMarks || 0))),
      }));

      const totalMax = normalizedSubjects.reduce((acc, s) => acc + s.maxMarks, 0) || prev.maxMarks;
      const totalPass = normalizedSubjects.reduce((acc, s) => acc + s.passingMarks, 0) || prev.passingMarks;
      const totalObtained = normalizedSubjects.reduce((acc, s) => acc + s.obtainedMarks, 0);
      const passedAll = normalizedSubjects.every((s) => s.obtainedMarks >= s.passingMarks);
      const pct = Number(((totalObtained / totalMax) * 100).toFixed(2));
      const { grade, status } = computeGrade(pct, passedAll);

      const approveAndPublish = Boolean(req.body?.approveAndPublish);
      const reason = sanitizeText(req.body?.reason || 'Marks evaluated & updated', 200);

      const history = Array.isArray(prev.correctionHistory) ? [...prev.correctionHistory] : [];
      if (prev.obtainedMarks > 0 || prev.resultApproved) {
        history.push({
          version: prev.resultVersion,
          editedBy: req.authUser!.email,
          editedAt: new Date().toISOString(),
          previousTotal: prev.obtainedMarks,
          newTotal: totalObtained,
          reason,
        });
      }

      const marksheetNo = prev.marksheetNo || (approveAndPublish ? `SPI-MKS-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}` : '');
      const marksheetVerificationHash =
        prev.marksheetVerificationHash || (approveAndPublish ? `MKS-${crypto.randomBytes(4).toString('hex').toUpperCase()}` : '');

      const updated = await db
        .update(examsAndResults)
        .set({
          subjects: normalizedSubjects,
          maxMarks: totalMax,
          passingMarks: totalPass,
          obtainedMarks: totalObtained,
          percentage: pct,
          grade,
          resultApproved: approveAndPublish,
          resultStatus: approveAndPublish ? status : 'review_pending',
          resultVersion: prev.obtainedMarks > 0 ? prev.resultVersion + 1 : prev.resultVersion,
          correctionHistory: history,
          marksheetNo,
          marksheetVerificationHash,
          issuedDate: approveAndPublish ? new Date().toISOString().slice(0, 10) : prev.issuedDate,
        })
        .where(eq(examsAndResults.id, id))
        .returning();

      await recordAudit(
        req,
        approveAndPublish ? 'MARKSHEET_APPROVED_PUBLISHED' : 'EXAM_MARKS_UPDATED',
        'exam',
        id,
        reason,
        `${prev.obtainedMarks}/${prev.maxMarks} (${prev.grade})`,
        `${totalObtained}/${totalMax} (${grade})`
      );

      res.json({ exam: updated[0] });
    } catch (err) {
      console.error('Marksheet update error:', err);
      res.status(500).json({ error: 'Unable to update marksheet scores.' });
    }
  }
);

// Bulk CSV/Excel Marks Import
advancedRouter.post(
  '/api/admin/exams/bulk-marks',
  requireAuth,
  requireModulePermission('marksheets', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rows.length === 0) return res.status(400).json({ error: 'No marks rows provided.' });

      let updatedCount = 0;
      for (const raw of rows as Array<Record<string, unknown>>) {
        const rollNumber = sanitizeText(raw.rollNumber, 60);
        const obtainedMarks = Number(raw.obtainedMarks ?? -1);
        if (!rollNumber || obtainedMarks < 0) continue;

        const found = await db.select().from(examsAndResults).where(eq(examsAndResults.rollNumber, rollNumber)).limit(1);
        if (found.length === 0) continue;
        const ex = found[0];
        const maxM = ex.maxMarks || 100;
        const clamped = Math.min(maxM, Math.max(0, obtainedMarks));
        const pct = Number(((clamped / maxM) * 100).toFixed(2));
        const { grade } = computeGrade(pct, clamped >= (ex.passingMarks || 40));

        await db
          .update(examsAndResults)
          .set({
            obtainedMarks: clamped,
            percentage: pct,
            grade,
            resultStatus: 'review_pending',
            resultApproved: false,
          })
          .where(eq(examsAndResults.id, ex.id));
        updatedCount += 1;
      }

      await recordAudit(req, 'BULK_MARKS_IMPORTED', 'exam', 'bulk', `Imported marks for ${updatedCount} roll numbers (queued for approval)`);
      res.json({ updatedCount, message: `Imported ${updatedCount} rows into review_pending state.` });
    } catch (err) {
      console.error('Bulk marks error:', err);
      res.status(500).json({ error: 'Bulk marks import failed.' });
    }
  }
);

// Migration Management
advancedRouter.patch(
  '/api/admin/migrations/:id',
  requireAuth,
  requireModulePermission('migrations', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const found = await db.select().from(migrationCertificates).where(eq(migrationCertificates.id, id)).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Migration record not found.' });
      const prev = found[0];
      const b = req.body ?? {};
      const status = sanitizeText(b.status || prev.status, 30);
      const allowed = ['pending', 'verified', 'approved', 'issued', 'rejected', 'cancelled'];
      if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid migration status.' });

      const feeCleared = b.feeCleared !== undefined ? Boolean(b.feeCleared) : prev.feeCleared;
      const documentVerified = b.documentVerified !== undefined ? Boolean(b.documentVerified) : prev.documentVerified;
      const legalMode = b.legalMode === 'awarding_body_referral' ? 'awarding_body_referral' : prev.legalMode;

      if (status === 'issued' && (!feeCleared || !documentVerified)) {
        return res.status(400).json({ error: 'Fee clearance and document verification must be completed before issuing Migration Certificate.' });
      }

      const updated = await db
        .update(migrationCertificates)
        .set({
          feeCleared,
          documentVerified,
          legalMode,
          status,
          issueDate: status === 'issued' ? new Date().toISOString().slice(0, 10) : prev.issueDate,
          authorizedBy: req.authUser!.fullName,
          remarks: sanitizeText(b.remarks || prev.remarks, 300),
        })
        .where(eq(migrationCertificates.id, id))
        .returning();

      await recordAudit(req, `MIGRATION_${status.toUpperCase()}`, 'migration', prev.migrationNo, `Mode=${legalMode}`, prev.status, status);
      res.json({ migration: updated[0] });
    } catch (err) {
      console.error('Migration update error:', err);
      res.status(500).json({ error: 'Failed to update migration record.' });
    }
  }
);

// Bulk Certificate Generation + Reprint + Correction
advancedRouter.post(
  '/api/admin/certificates/bulk',
  requireAuth,
  requireModulePermission('certificates', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const courseId = Number(req.body?.courseId);
      const documentType = sanitizeText(req.body?.documentType || 'Course Completion Certificate', 80);
      const grade = sanitizeText(req.body?.grade || 'A', 10);
      const legalAuthorityNote = sanitizeText(
        req.body?.legalAuthorityNote ||
          'Institutional certificate issued by Success Point Educational Institute for authorized training/coaching.',
        250
      );

      if (/university degree|bachelor|master of|ugc degree|mbbs|b\.tech/i.test(documentType)) {
        return res.status(400).json({
          error: 'Unauthorized document claim blocked: Success Point cannot issue statutory university degrees.',
        });
      }

      const enrolledList = await db
        .select({ student: students, user: users, course: courses })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .innerJoin(courses, eq(students.courseId, courses.id))
        .where(and(eq(students.courseId, courseId), eq(students.isDeleted, false)));

      if (enrolledList.length === 0) {
        return res.status(404).json({ error: 'No active students found in this course.' });
      }

      const created = [];
      for (const row of enrolledList) {
        const certificateNo = `SPEI-CERT-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
        const verificationHash = `VRF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const cert = await db
          .insert(certificates)
          .values({
            certificateNo,
            verificationHash,
            documentType,
            studentId: row.student.id,
            courseId: row.course.id,
            districtId: row.student.districtId,
            franchiseId: row.student.franchiseId,
            studentName: row.user.fullName,
            courseTitle: row.course.title,
            grade,
            issueDate: new Date().toISOString().slice(0, 10),
            authorizedSignatory: req.authUser!.fullName,
            legalAuthorityNote,
            status: 'issued',
          })
          .returning();
        created.push(cert[0]);
      }

      await recordAudit(req, 'CERTIFICATES_BULK_ISSUED', 'certificate', `${created.length}`, `Type=${documentType}, Course=${courseId}`);
      res.status(201).json({ certificates: created, count: created.length });
    } catch (err) {
      console.error('Bulk certificate error:', err);
      res.status(500).json({ error: 'Bulk certificate generation failed.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/certificates/:id/reprint',
  requireAuth,
  requireModulePermission('certificates', 'print'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const found = await db.select().from(certificates).where(eq(certificates.id, id)).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Certificate not found.' });
      const prev = found[0];
      const history = Array.isArray(prev.reprintHistory) ? [...prev.reprintHistory] : [];
      history.push({ by: req.authUser!.email, at: new Date().toISOString() });
      const updated = await db
        .update(certificates)
        .set({ reprintCount: prev.reprintCount + 1, reprintHistory: history })
        .where(eq(certificates.id, id))
        .returning();
      await recordAudit(req, 'CERTIFICATE_REPRINTED', 'certificate', prev.certificateNo, `Reprint #${updated[0].reprintCount}`);
      res.json({ certificate: updated[0] });
    } catch (err) {
      console.error('Certificate reprint error:', err);
      res.status(500).json({ error: 'Failed to record certificate reprint.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/certificates/:id/correct',
  requireAuth,
  requireModulePermission('certificates', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const found = await db.select().from(certificates).where(eq(certificates.id, id)).limit(1);
      if (found.length === 0) return res.status(404).json({ error: 'Certificate not found.' });
      const prev = found[0];
      const studentName = sanitizeText(req.body?.studentName || prev.studentName, 120);
      const grade = sanitizeText(req.body?.grade || prev.grade, 10);
      const correctionNotes = sanitizeText(req.body?.correctionNotes || 'Verified spelling/grade correction', 300);

      const updated = await db
        .update(certificates)
        .set({ studentName, grade, correctionNotes })
        .where(eq(certificates.id, id))
        .returning();

      await recordAudit(
        req,
        'CERTIFICATE_CORRECTED',
        'certificate',
        prev.certificateNo,
        correctionNotes,
        `${prev.studentName} (${prev.grade})`,
        `${studentName} (${grade})`
      );
      res.json({ certificate: updated[0] });
    } catch (err) {
      console.error('Certificate correct error:', err);
      res.status(500).json({ error: 'Failed to correct certificate.' });
    }
  }
);

// ==================== 7. BACKUPS, SOFT DELETE, AUDIT & RBAC ====================

advancedRouter.get(
  '/api/admin/security-and-ops',
  requireAuth,
  requireRole(['super_admin', 'admin', 'exam_controller', 'office_manager', 'admission_officer', 'accountant', 'district_coordinator']),
  async (_req, res) => {
    try {
      const [
        allBackups,
        allDeleted,
        allSessions,
        recentLogins,
        allTemplates,
        allBranding,
        allMigrations,
        allTestimonials,
        cmsVersions,
        settingsRows,
      ] = await Promise.all([
        db
          .select({
            id: databaseBackups.id,
            backupCode: databaseBackups.backupCode,
            backupType: databaseBackups.backupType,
            recordCounts: databaseBackups.recordCounts,
            checksumSha256: databaseBackups.checksumSha256,
            createdBy: databaseBackups.createdBy,
            status: databaseBackups.status,
            lastTestedAt: databaseBackups.lastTestedAt,
            createdAt: databaseBackups.createdAt,
          })
          .from(databaseBackups)
          .orderBy(desc(databaseBackups.id))
          .limit(20),
        db.select().from(deletedRecordsArchive).orderBy(desc(deletedRecordsArchive.id)).limit(30),
        db
          .select({
            id: userSessions.id,
            sessionId: userSessions.sessionId,
            userId: userSessions.userId,
            role: userSessions.role,
            ipAddress: userSessions.ipAddress,
            userAgent: userSessions.userAgent,
            isActive: userSessions.isActive,
            lastActivityAt: userSessions.lastActivityAt,
            createdAt: userSessions.createdAt,
          })
          .from(userSessions)
          .where(eq(userSessions.isActive, true))
          .orderBy(desc(userSessions.lastActivityAt)),
        db.select().from(loginAttempts).orderBy(desc(loginAttempts.id)).limit(40),
        db.select().from(documentTemplates).orderBy(documentTemplates.id),
        db.select().from(brandingAssets).orderBy(brandingAssets.id),
        db.select().from(migrationCertificates).orderBy(desc(migrationCertificates.id)),
        db.select().from(testimonials).orderBy(desc(testimonials.id)),
        db.select().from(cmsContentVersions).orderBy(desc(cmsContentVersions.id)).limit(25),
        db.select().from(siteSettings),
      ]);

      const settingsMap: Record<string, unknown> = {};
      for (const row of settingsRows) settingsMap[row.key] = row.value;

      res.json({
        backups: allBackups,
        deletedArchive: allDeleted,
        activeSessions: allSessions,
        loginAttempts: recentLogins,
        templates: allTemplates,
        branding: allBranding,
        migrations: allMigrations,
        testimonials: allTestimonials,
        cmsVersions,
        settingsMap,
      });
    } catch (err) {
      console.error('Security & ops load error:', err);
      res.status(500).json({ error: 'Unable to load security and governance modules.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/backups/create',
  requireAuth,
  requireModulePermission('backups', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const backupType = req.body?.backupType === 'scheduled_daily' ? 'scheduled_daily' : 'manual';
      const [dRows, cRows, fRows, aRows, sRows, pRows, eRows, certRows, migRows, nRows, tplRows] = await Promise.all([
        db.select().from(districts),
        db.select().from(courses),
        db.select().from(franchises),
        db.select().from(applications),
        db.select().from(students),
        db.select().from(payments),
        db.select().from(examsAndResults),
        db.select().from(certificates),
        db.select().from(migrationCertificates),
        db.select().from(notifications),
        db.select().from(documentTemplates),
      ]);

      const snapshot = {
        createdAt: new Date().toISOString(),
        institution: 'Success Point Educational Institute',
        tables: {
          districts: dRows,
          courses: cRows,
          franchises: fRows,
          applications: aRows,
          students: sRows,
          payments: pRows,
          examsAndResults: eRows,
          certificates: certRows,
          migrationCertificates: migRows,
          notifications: nRows,
          documentTemplates: tplRows,
        },
      };

      const recordCounts = {
        districts: dRows.length,
        courses: cRows.length,
        franchises: fRows.length,
        applications: aRows.length,
        students: sRows.length,
        payments: pRows.length,
        exams: eRows.length,
        certificates: certRows.length,
        migrations: migRows.length,
      };

      const { encryptedPayload, checksumSha256 } = encryptBackupPayload(snapshot);
      const backupCode = `BKP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(100, 999)}`;

      const inserted = await db
        .insert(databaseBackups)
        .values({
          backupCode,
          backupType,
          recordCounts,
          checksumSha256,
          encryptedPayload,
          createdBy: req.authUser!.email,
          status: 'verified',
        })
        .returning({
          id: databaseBackups.id,
          backupCode: databaseBackups.backupCode,
          backupType: databaseBackups.backupType,
          recordCounts: databaseBackups.recordCounts,
          checksumSha256: databaseBackups.checksumSha256,
          createdBy: databaseBackups.createdBy,
          status: databaseBackups.status,
          createdAt: databaseBackups.createdAt,
        });

      await recordAudit(req, 'BACKUP_CREATED', 'backup', backupCode, `AES-256-GCM encrypted snapshot (${sRows.length} students)`);
      res.status(201).json({ backup: inserted[0] });
    } catch (err) {
      console.error('Backup create error:', err);
      res.status(500).json({ error: 'Failed to create encrypted backup.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/backups/:id/test',
  requireAuth,
  requireModulePermission('backups', 'view'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const rows = await db.select().from(databaseBackups).where(eq(databaseBackups.id, id)).limit(1);
      if (rows.length === 0) return res.status(404).json({ error: 'Backup not found.' });
      const bkp = rows[0];
      const decoded = decryptBackupPayload(bkp.encryptedPayload, bkp.checksumSha256);
      const updated = await db
        .update(databaseBackups)
        .set({ status: 'test_passed', lastTestedAt: new Date() })
        .where(eq(databaseBackups.id, id))
        .returning({
          id: databaseBackups.id,
          backupCode: databaseBackups.backupCode,
          status: databaseBackups.status,
          lastTestedAt: databaseBackups.lastTestedAt,
        });
      await recordAudit(req, 'BACKUP_RESTORE_TESTED', 'backup', bkp.backupCode, `Integrity SHA-256 verified (${Object.keys(decoded).length} keys)`);
      res.json({ backup: updated[0], message: 'AES-256-GCM decryption & SHA-256 checksum verified cleanly.' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Backup integrity test failed.';
      res.status(400).json({ error: msg });
    }
  }
);

advancedRouter.get(
  '/api/admin/backups/:id/export',
  requireAuth,
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const rows = await db.select().from(databaseBackups).where(eq(databaseBackups.id, id)).limit(1);
      if (rows.length === 0) return res.status(404).json({ error: 'Backup not found.' });
      await recordAudit(req, 'BACKUP_DOWNLOADED', 'backup', rows[0].backupCode, 'Super Admin exported encrypted backup bundle');
      res.setHeader('Content-Disposition', `attachment; filename="${rows[0].backupCode}.enc.json"`);
      res.json({
        backupCode: rows[0].backupCode,
        checksumSha256: rows[0].checksumSha256,
        algorithm: 'AES-256-GCM',
        encryptedPayload: rows[0].encryptedPayload,
        createdAt: rows[0].createdAt,
      });
    } catch (err) {
      console.error('Backup export error:', err);
      res.status(500).json({ error: 'Failed to export backup.' });
    }
  }
);

// Soft-delete & Recovery Vault (Non-destructive; IDs remain reserved and never reused)
advancedRouter.post(
  '/api/admin/soft-delete',
  requireAuth,
  requireRole(['super_admin', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const tableName = sanitizeText(req.body?.tableName, 40);
      const recordId = Number(req.body?.recordId);
      const reason = sanitizeText(req.body?.reason || 'Soft-deleted by administrator', 240);
      if (!['students', 'applications'].includes(tableName) || !Number.isInteger(recordId)) {
        return res.status(400).json({ error: 'Supported soft-delete targets: students or applications.' });
      }

      if (tableName === 'students') {
        const rows = await db.select().from(students).where(eq(students.id, recordId)).limit(1);
        if (rows.length === 0) return res.status(404).json({ error: 'Student not found.' });
        await db.update(students).set({ isDeleted: true, status: 'cancelled' }).where(eq(students.id, recordId));
        await db.insert(deletedRecordsArchive).values({
          tableName: 'students',
          recordId: String(recordId),
          recordLabel: rows[0].enrollmentNo,
          recordData: rows[0] as unknown as Record<string, unknown>,
          deletedByEmail: req.authUser!.email,
          deletedReason: reason,
        });
        await recordAudit(req, 'STUDENT_SOFT_DELETED', 'student', rows[0].enrollmentNo, reason);
      } else {
        const rows = await db.select().from(applications).where(eq(applications.id, recordId)).limit(1);
        if (rows.length === 0) return res.status(404).json({ error: 'Application not found.' });
        await db.update(applications).set({ isDeleted: true }).where(eq(applications.id, recordId));
        await db.insert(deletedRecordsArchive).values({
          tableName: 'applications',
          recordId: String(recordId),
          recordLabel: rows[0].applicationId,
          recordData: rows[0] as unknown as Record<string, unknown>,
          deletedByEmail: req.authUser!.email,
          deletedReason: reason,
        });
        await recordAudit(req, 'APPLICATION_SOFT_DELETED', 'application', rows[0].applicationId, reason);
      }
      res.json({ message: 'Record archived (soft-deleted). Student ID remains reserved and protected from reuse.' });
    } catch (err) {
      console.error('Soft delete error:', err);
      res.status(500).json({ error: 'Soft delete failed.' });
    }
  }
);

advancedRouter.post(
  '/api/admin/restore-deleted/:archiveId',
  requireAuth,
  requireRole(['super_admin', 'admin']),
  async (req: AuthRequest, res) => {
    try {
      const archiveId = Number(req.params.archiveId);
      const rows = await db.select().from(deletedRecordsArchive).where(eq(deletedRecordsArchive.id, archiveId)).limit(1);
      if (rows.length === 0) return res.status(404).json({ error: 'Archived record not found.' });
      const rec = rows[0];
      const recId = Number(rec.recordId);

      if (rec.tableName === 'students') {
        await db.update(students).set({ isDeleted: false, status: 'active' }).where(eq(students.id, recId));
      } else if (rec.tableName === 'applications') {
        await db.update(applications).set({ isDeleted: false }).where(eq(applications.id, recId));
      }
      await db.update(deletedRecordsArchive).set({ restored: true }).where(eq(deletedRecordsArchive.id, archiveId));
      await recordAudit(req, 'DELETED_RECORD_RESTORED', rec.tableName, rec.recordLabel, 'Restored from archive vault');
      res.json({ message: `Restored ${rec.tableName} record (${rec.recordLabel}).` });
    } catch (err) {
      console.error('Restore deleted error:', err);
      res.status(500).json({ error: 'Restore failed.' });
    }
  }
);

advancedRouter.patch(
  '/api/admin/payments/:id',
  requireAuth,
  requireModulePermission('payments', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 30);
      const reason = sanitizeText(req.body?.reason || 'Verified financial adjustment', 200);
      if (!['paid', 'pending', 'failed'].includes(status)) {
        return res.status(400).json({ error: 'Invalid payment status.' });
      }
      const prev = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
      if (prev.length === 0) return res.status(404).json({ error: 'Payment record not found.' });
      const updated = await db.update(payments).set({ status }).where(eq(payments.id, id)).returning();
      await recordAudit(req, 'PAYMENT_RECORD_MODIFIED', 'payment', prev[0].receiptNo, reason, prev[0].status, status);
      res.json({ payment: updated[0] });
    } catch (err) {
      console.error('Payment modify error:', err);
      res.status(500).json({ error: 'Unable to modify payment record.' });
    }
  }
);
