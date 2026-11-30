import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { and, desc, eq, ilike, or } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  applications,
  assignments,
  attendanceLogs,
  auditLogs,
  blogPosts,
  brandingAssets,
  certificates,
  courses,
  districts,
  documentTemplates,
  enquiries,
  examsAndResults,
  franchises,
  galleryItems,
  loginAttempts,
  migrationCertificates,
  newsletterSubscribers,
  notifications,
  passwordResetHistory,
  payments,
  siteSettings,
  staffLeaveRequests,
  staffTasks,
  staffWorkReports,
  students,
  studyMaterials,
  supportTickets,
  testimonials,
  userSessions,
  users,
} from './src/db/schema.ts';
import {
  generateStrongTempPassword,
  hashPassword,
  isPasswordInHistory,
  isValidEmail,
  isValidIndianMobile,
  isValidPinCode,
  rateLimit,
  sanitizeText,
  sha256Hex,
  validatePasswordPolicy,
  validateUploadedDataUri,
  verifyPassword,
} from './src/lib/security.ts';
import { createServerSession } from './src/lib/sessionHelper.ts';
import {
  DEFAULT_ROLE_PERMISSION_MATRIX,
  optionalAuth,
  requireAuth,
  requireModulePermission,
  requireRole,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { advancedRouter, generateNextStudentId } from './src/routes/advancedRoutes.ts';
import { generateNextUserCode, generateUniqueUsername, multiUserRouter } from './src/routes/multiUserRoutes.ts';

const PORT = 3000;
const app = express();

// Temporary in-memory 2FA challenge store (short-lived 5 min TTL, max 5 attempts)
const twoFactorChallenges = new Map<
  string,
  { userId: number; code: string; expiresAt: number; attempts: number }
>();

app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

// Security headers (preserve iframe embedding in AI Studio)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  next();
});

app.use(advancedRouter);
app.use(multiUserRouter);

async function logAudit(
  actorUserId: number | null,
  actorEmail: string,
  action: string,
  entityType: string,
  entityId: string | number = '',
  details = ''
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId,
      actorEmail,
      action,
      entityType,
      entityId: String(entityId),
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

// SEO: robots.txt and sitemap.xml
app.get('/robots.txt', (_req, res) => {
  const baseUrl = process.env.APP_URL || 'https://successpointedu.in';
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`
  );
});

app.get('/sitemap.xml', async (_req, res) => {
  const baseUrl = process.env.APP_URL || 'https://successpointedu.in';
  const routes = ['/', '/#about', '/#courses', '/#admissions', '/#notifications', '/#gallery', '/#franchise', '/#contact'];
  const urls = routes
    .map(
      (r) =>
        `  <url><loc>${baseUrl}${r}</loc><changefreq>weekly</changefreq><priority>${r === '/' ? '1.0' : '0.8'}</priority></url>`
    )
    .join('\n');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`
  );
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'success-point-educational-institute' });
});

// ==================== PUBLIC & CMS ROUTES ====================

app.get('/api/public/home', async (_req, res) => {
  try {
    await ensureSeeded();
    const [
      allDistricts,
      allCourses,
      allNotifications,
      allGallery,
      allBlogs,
      allTestimonials,
      approvedFranchises,
      allSettings,
      allBranding,
      allTemplates,
    ] = await Promise.all([
      db.select().from(districts).orderBy(districts.id),
      db.select().from(courses).where(eq(courses.isActive, true)).orderBy(courses.id),
      db.select().from(notifications).where(eq(notifications.isActive, true)).orderBy(desc(notifications.isPinned), desc(notifications.id)),
      db.select().from(galleryItems).orderBy(desc(galleryItems.id)),
      db.select().from(blogPosts).orderBy(desc(blogPosts.id)),
      db.select().from(testimonials).where(eq(testimonials.isActive, true)).orderBy(desc(testimonials.id)),
      db.select({
        id: franchises.id,
        centerCode: franchises.centerCode,
        organizationName: franchises.organizationName,
        applicantName: franchises.applicantName,
        mobile: franchises.mobile,
        email: franchises.email,
        address: franchises.address,
        districtId: franchises.districtId,
        districtName: franchises.districtName,
        state: franchises.state,
        lat: franchises.lat,
        lng: franchises.lng,
        status: franchises.status,
      }).from(franchises).where(eq(franchises.status, 'approved')),
      db.select().from(siteSettings),
      db.select().from(brandingAssets).orderBy(brandingAssets.id),
      db.select().from(documentTemplates).orderBy(documentTemplates.id),
    ]);

    const settingsMap: Record<string, unknown> = {};
    for (const s of allSettings) settingsMap[s.key] = s.value;

    res.json({
      settings: settingsMap.institution_profile ?? {},
      whatsapp: settingsMap.whatsapp_config ?? {},
      cmsContent: settingsMap.cms_content ?? {},
      themeConfig: settingsMap.theme_config ?? {},
      seoConfig: settingsMap.seo_config ?? {},
      legalPages: settingsMap.legal_pages ?? {},
      securityPolicy: settingsMap.security_policy ?? { inactivityTimeoutMinutes: 10, warningBeforeSeconds: 60 },
      districts: allDistricts,
      courses: allCourses,
      notifications: allNotifications,
      gallery: allGallery,
      blogs: allBlogs,
      testimonials: allTestimonials,
      centres: approvedFranchises,
      branding: allBranding,
      templates: allTemplates,
    });
  } catch (err) {
    console.error('Failed to load home data:', err);
    res.status(500).json({ error: 'Unable to load institution data. Please try again.' });
  }
});

app.get('/api/courses', async (req, res) => {
  try {
    await ensureSeeded();
    const category = sanitizeText(req.query.category, 80);
    const q = sanitizeText(req.query.q, 80);
    let rows = await db.select().from(courses).where(eq(courses.isActive, true)).orderBy(courses.id);
    if (category && category !== 'All') {
      rows = rows.filter((c) => c.category === category);
    }
    if (q) {
      const lower = q.toLowerCase();
      rows = rows.filter(
        (c) =>
          c.title.toLowerCase().includes(lower) ||
          c.description.toLowerCase().includes(lower) ||
          c.category.toLowerCase().includes(lower)
      );
    }
    res.json({ courses: rows });
  } catch (err) {
    console.error('Courses fetch error:', err);
    res.status(500).json({ error: 'Failed to load courses.' });
  }
});

app.get('/api/applications/track/:applicationId', async (req, res) => {
  try {
    await ensureSeeded();
    const appId = sanitizeText(req.params.applicationId, 40).toUpperCase();
    if (!appId) {
      return res.status(400).json({ error: 'Please provide a valid Application ID.' });
    }
    const found = await db
      .select({
        applicationId: applications.applicationId,
        fullName: applications.fullName,
        districtName: applications.districtName,
        state: applications.state,
        status: applications.status,
        remarks: applications.remarks,
        createdAt: applications.createdAt,
        updatedAt: applications.updatedAt,
        courseTitle: courses.title,
        courseCategory: courses.category,
      })
      .from(applications)
      .innerJoin(courses, eq(applications.courseId, courses.id))
      .where(eq(applications.applicationId, appId))
      .limit(1);

    if (found.length === 0) {
      return res.status(404).json({ error: `No application found matching ID ${appId}.` });
    }
    res.json({ application: found[0] });
  } catch (err) {
    console.error('Track application error:', err);
    res.status(500).json({ error: 'Unable to verify application status.' });
  }
});

app.get('/api/certificates/verify/:code', async (req, res) => {
  try {
    await ensureSeeded();
    const code = sanitizeText(req.params.code, 60).toUpperCase();
    const found = await db
      .select({
        certificateNo: certificates.certificateNo,
        verificationHash: certificates.verificationHash,
        studentName: certificates.studentName,
        courseTitle: certificates.courseTitle,
        grade: certificates.grade,
        issueDate: certificates.issueDate,
        status: certificates.status,
      })
      .from(certificates)
      .where(or(eq(certificates.certificateNo, code), eq(certificates.verificationHash, code)))
      .limit(1);

    if (found.length === 0) {
      return res.status(404).json({ error: 'Certificate record not found or invalid verification code.' });
    }
    res.json({ certificate: found[0] });
  } catch (err) {
    console.error('Certificate verify error:', err);
    res.status(500).json({ error: 'Failed to verify certificate.' });
  }
});

app.post('/api/applications', rateLimit('apply', 15, 60_000), optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const body = req.body ?? {};
    const fullName = sanitizeText(body.fullName, 120);
    const fatherName = sanitizeText(body.fatherName, 120);
    const motherName = sanitizeText(body.motherName, 120);
    const dob = sanitizeText(body.dob, 20);
    const gender = sanitizeText(body.gender, 20);
    const mobile = sanitizeText(body.mobile, 20);
    const email = sanitizeText(body.email, 150).toLowerCase();
    const address = sanitizeText(body.address, 300);
    const state = sanitizeText(body.state || 'Assam', 60);
    const districtName = sanitizeText(body.districtName || 'Dhubri', 80);
    const pinCode = sanitizeText(body.pinCode, 10);
    const qualification = sanitizeText(body.qualification, 120);
    const courseId = Number(body.courseId);
    const franchiseId = body.franchiseId ? Number(body.franchiseId) : null;

    if (!fullName || !fatherName || !motherName || !dob || !gender || !address || !qualification) {
      return res.status(400).json({ error: 'Please complete all required personal and academic fields.' });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!isValidPinCode(pinCode)) {
      return res.status(400).json({ error: 'Please enter a valid 6-digit PIN code.' });
    }
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return res.status(400).json({ error: 'Please select a valid course.' });
    }

    const courseFound = await db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
    if (courseFound.length === 0) {
      return res.status(404).json({ error: 'Selected course was not found.' });
    }

    const photoData = validateUploadedDataUri(body.photoData);
    const documentName = sanitizeText(body.documentName, 120);
    const documentData = validateUploadedDataUri(body.documentData);

    const matchedDistrict = await db
      .select()
      .from(districts)
      .where(ilike(districts.name, districtName))
      .limit(1);

    const uniqueSuffix = crypto.randomInt(1000, 9999);
    const applicationId = `SPEI-2026-${Date.now().toString().slice(-4)}${uniqueSuffix}`;

    const inserted = await db
      .insert(applications)
      .values({
        applicationId,
        userId: req.authUser?.id ?? null,
        courseId,
        districtId: matchedDistrict[0]?.id ?? null,
        franchiseId,
        fullName,
        fatherName,
        motherName,
        dob,
        gender,
        mobile: mobile.replace(/\D/g, '').slice(-10),
        email,
        address,
        state,
        districtName,
        pinCode,
        qualification,
        photoData,
        documentName,
        documentData,
        status: 'submitted',
        remarks: `Application received for ${courseFound[0].title}. Queued for document verification.`,
        isSample: false,
      })
      .returning();

    await logAudit(
      req.authUser?.id ?? null,
      email,
      'ADMISSION_APPLIED',
      'application',
      applicationId,
      `Course: ${courseFound[0].title}, District: ${districtName}`
    );

    res.status(201).json({
      application: {
        applicationId: inserted[0].applicationId,
        fullName: inserted[0].fullName,
        courseTitle: courseFound[0].title,
        districtName: inserted[0].districtName,
        status: inserted[0].status,
        remarks: inserted[0].remarks,
      },
      message: 'Application submitted successfully.',
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to submit application.';
    console.error('Application submit error:', err);
    res.status(400).json({ error: msg });
  }
});

app.post('/api/franchises/apply', rateLimit('franchise_apply', 10, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const body = req.body ?? {};
    const applicantName = sanitizeText(body.applicantName, 120);
    const organizationName = sanitizeText(body.organizationName, 160);
    const mobile = sanitizeText(body.mobile, 20);
    const email = sanitizeText(body.email, 150).toLowerCase();
    const address = sanitizeText(body.address, 300);
    const districtName = sanitizeText(body.districtName, 80);
    const state = sanitizeText(body.state || 'Assam', 60);
    const proposedLocation = sanitizeText(body.proposedLocation, 160);
    const infrastructureDetails = sanitizeText(body.infrastructureDetails, 400);
    const experienceYears = Math.max(0, Math.min(60, Number(body.experienceYears || 0)));

    if (!applicantName || !organizationName || !address || !districtName || !proposedLocation || !infrastructureDetails) {
      return res.status(400).json({ error: 'All franchise registration fields are required.' });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: 'Please provide a valid 10-digit mobile number.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }

    const documentName = sanitizeText(body.documentName, 120);
    const documentData = validateUploadedDataUri(body.documentData);

    const matchedDistrict = await db
      .select()
      .from(districts)
      .where(ilike(districts.name, districtName))
      .limit(1);

    const centerCode = `SPEI-${districtName.slice(0, 3).toUpperCase()}-${crypto.randomInt(100, 999)}`;

    const inserted = await db
      .insert(franchises)
      .values({
        centerCode,
        applicantName,
        organizationName,
        mobile: mobile.replace(/\D/g, '').slice(-10),
        email,
        address,
        districtId: matchedDistrict[0]?.id ?? null,
        districtName,
        state,
        proposedLocation,
        infrastructureDetails,
        experienceYears,
        documentName,
        documentData,
        lat: matchedDistrict[0]?.lat ?? 26.1445,
        lng: matchedDistrict[0]?.lng ?? 91.7362,
        status: 'pending',
        isSample: false,
      })
      .returning();

    await logAudit(null, email, 'FRANCHISE_APPLIED', 'franchise', centerCode, `District: ${districtName}`);

    res.status(201).json({
      franchise: {
        centerCode: inserted[0].centerCode,
        organizationName: inserted[0].organizationName,
        status: inserted[0].status,
      },
      message: 'Franchise application submitted. Head Office Admin approval is required before activation.',
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to submit franchise application.';
    console.error('Franchise apply error:', err);
    res.status(400).json({ error: msg });
  }
});

app.post('/api/enquiries', rateLimit('enquiry', 20, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const body = req.body ?? {};
    const name = sanitizeText(body.name, 120);
    const mobile = sanitizeText(body.mobile, 20);
    const email = sanitizeText(body.email || '', 150);
    const districtName = sanitizeText(body.districtName || 'Dhubri', 80);
    const subject = sanitizeText(body.subject, 160);
    const message = sanitizeText(body.message, 1000);
    const source = sanitizeText(body.source || 'contact_form', 40);

    if (!name || !subject || !message) {
      return res.status(400).json({ error: 'Name, subject, and message are required.' });
    }
    if (!isValidIndianMobile(mobile)) {
      return res.status(400).json({ error: 'Please provide a valid 10-digit mobile number.' });
    }

    const inserted = await db
      .insert(enquiries)
      .values({ name, mobile, email, districtName, subject, message, source })
      .returning();
    res.status(201).json({ enquiry: inserted[0], message: 'Thank you! Our academic desk will contact you shortly.' });
  } catch (err) {
    console.error('Enquiry error:', err);
    res.status(500).json({ error: 'Failed to submit enquiry.' });
  }
});

app.post('/api/newsletter', rateLimit('newsletter', 15, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    await db
      .insert(newsletterSubscribers)
      .values({ email })
      .onConflictDoNothing({ target: newsletterSubscribers.email });
    res.json({ message: 'Subscribed to Success Point updates and exam alerts.' });
  } catch (err) {
    console.error('Newsletter error:', err);
    res.status(500).json({ error: 'Unable to subscribe right now.' });
  }
});

// ==================== AUTHENTICATION & PORTAL SESSION ROUTES ====================

app.get('/api/auth/bootstrap-status', async (_req, res) => {
  try {
    await ensureSeeded();
    const existingAdmins = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.role, 'super_admin'));
    const hasClaimedAdminPassword = existingAdmins.some((a) => Boolean(a.passwordHash));
    const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim());

    const sampleProfiles = await db
      .select({
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
      })
      .from(users)
      .where(eq(users.isSample, true));

    res.json({
      adminClaimed: hasClaimedAdminPassword || hasEnvPasscode,
      sampleProfiles,
    });
  } catch (err) {
    console.error('Bootstrap status error:', err);
    res.status(500).json({ error: 'Unable to check portal configuration.' });
  }
});

app.post('/api/auth/claim-admin', rateLimit('claim_admin', 5, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      return res.status(403).json({ error: 'Administrator passcode is managed via server environment.' });
    }

    const existingAdmins = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.role, 'super_admin'));
    if (existingAdmins.some((a) => Boolean(a.passwordHash))) {
      return res.status(409).json({ error: 'Administrator account has already been claimed.' });
    }

    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const fullName = sanitizeText(req.body?.fullName || 'Institute Administrator', 120);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Valid administrator email is required.' });
    }
    const policy = validatePasswordPolicy(password);
    if (!policy.valid) {
      return res.status(400).json({ error: policy.errors.join(' ') });
    }

    const passwordHash = await hashPassword(password);
    const uid = `admin_${crypto.randomUUID()}`;
    const username = await generateUniqueUsername(fullName);

    const upserted = await db
      .insert(users)
      .values({
        uid,
        userCode: 'SPI/SA/0001',
        username,
        email,
        fullName,
        role: 'super_admin',
        department: 'Head Office Governance',
        designation: 'Super Administrator',
        passwordHash,
        passwordChangedAt: new Date(),
        passwordHistory: [passwordHash],
        permissionMatrix: DEFAULT_ROLE_PERMISSION_MATRIX.super_admin,
        twoFactorEnabled: true,
        status: 'active',
        isSample: false,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          fullName,
          role: 'super_admin',
          userCode: 'SPI/SA/0001',
          passwordHash,
          passwordChangedAt: new Date(),
          passwordHistory: [passwordHash],
          twoFactorEnabled: true,
          status: 'active',
        },
      })
      .returning();

    await logAudit(upserted[0].id, email, 'ADMIN_ACCOUNT_CLAIMED', 'user', upserted[0].id);

    const { token } = await createServerSession(req, res, upserted[0], true);

    res.status(201).json({
      token,
      user: {
        id: upserted[0].id,
        uid: upserted[0].uid,
        userCode: upserted[0].userCode,
        username: upserted[0].username,
        email: upserted[0].email,
        fullName: upserted[0].fullName,
        role: upserted[0].role,
        department: upserted[0].department,
        designation: upserted[0].designation,
        mustChangePassword: false,
        permissionMatrix: upserted[0].permissionMatrix,
        twoFactorEnabled: upserted[0].twoFactorEnabled,
      },
    });
  } catch (err) {
    console.error('Claim admin error:', err);
    res.status(500).json({ error: 'Failed to initialize administrator account.' });
  }
});

app.post('/api/auth/register', rateLimit('register', 15, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const fullName = sanitizeText(req.body?.fullName, 120);
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const phone = sanitizeText(req.body?.phone, 20);
    const districtName = sanitizeText(req.body?.districtName || 'Dhubri', 80);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!fullName || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Full name and valid email are required.' });
    }
    if (!isValidIndianMobile(phone)) {
      return res.status(400).json({ error: 'Valid 10-digit Indian mobile number is required.' });
    }
    const policy = validatePasswordPolicy(password);
    if (!policy.valid) {
      return res.status(400).json({ error: policy.errors.join(' ') });
    }

    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const matchedDistrict = await db.select().from(districts).where(ilike(districts.name, districtName)).limit(1);
    const uid = `student_${crypto.randomUUID()}`;
    const userCode = await generateNextUserCode('student');
    const username = await generateUniqueUsername(fullName);
    const passwordHash = await hashPassword(password);

    const inserted = await db
      .insert(users)
      .values({
        uid,
        userCode,
        username,
        email,
        fullName,
        phone: phone.replace(/\D/g, '').slice(-10),
        role: 'student',
        department: 'Student Portal',
        designation: 'Student',
        districtId: matchedDistrict[0]?.id ?? null,
        passwordHash,
        passwordChangedAt: new Date(),
        passwordHistory: [passwordHash],
        permissionMatrix: DEFAULT_ROLE_PERMISSION_MATRIX.student,
        status: 'active',
        isSample: false,
      })
      .returning();

    await db
      .update(applications)
      .set({ userId: inserted[0].id })
      .where(eq(applications.email, email));

    const { token } = await createServerSession(req, res, inserted[0], true);
    await logAudit(inserted[0].id, email, 'USER_REGISTERED', 'user', inserted[0].id);

    res.status(201).json({
      token,
      user: {
        id: inserted[0].id,
        uid: inserted[0].uid,
        userCode: inserted[0].userCode,
        username: inserted[0].username,
        email: inserted[0].email,
        fullName: inserted[0].fullName,
        role: inserted[0].role,
        department: inserted[0].department,
        designation: inserted[0].designation,
        districtId: inserted[0].districtId,
        mustChangePassword: false,
        permissionMatrix: inserted[0].permissionMatrix,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/login', rateLimit('login', 20, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.email || '', 160);
    const identifierLower = rawIdentifier.toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberSession = req.body?.rememberSession !== false;
    const ip = req.ip || req.socket.remoteAddress || '';
    const ua = String(req.headers['user-agent'] || '').slice(0, 200);

    if (!rawIdentifier || !password) {
      return res.status(400).json({ error: 'Login ID / Email / Username and password are required.' });
    }

    let found = await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, identifierLower),
          eq(users.username, identifierLower),
          ilike(users.userCode, rawIdentifier)
        )
      )
      .limit(1);

    // Fallback: match Student Enrollment ID (e.g., SPI/DHB/2026/00001)
    if (found.length === 0) {
      const studentMatch = await db
        .select({ userId: students.userId })
        .from(students)
        .where(and(ilike(students.enrollmentNo, rawIdentifier), eq(students.isDeleted, false)))
        .limit(1);
      if (studentMatch.length > 0) {
        found = await db.select().from(users).where(eq(users.id, studentMatch[0].userId)).limit(1);
      }
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (found.length === 0) {
      await db.insert(loginAttempts).values({ email: identifierLower, ipAddress: ip, userAgent: ua, success: false, suspicious: false, reason: 'unknown_identifier' });
      return res.status(401).json({ error: 'Invalid login credentials.' });
    }

    const user = found[0];
    if (user.status === 'suspended' || user.status === 'inactive') {
      await db.insert(loginAttempts).values({ email: user.email, ipAddress: ip, userAgent: ua, success: false, suspicious: true, reason: `${user.status}_account` });
      return res.status(403).json({ error: `Account is ${user.status}. Contact Head Office Administration.` });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const waitMin = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      await db.insert(loginAttempts).values({ email: user.email, ipAddress: ip, userAgent: ua, success: false, suspicious: true, reason: 'locked_account_attempt' });
      return res.status(423).json({ error: `Account temporarily locked after repeated failed attempts. Try again in ${waitMin} minute(s).` });
    }

    if (user.mustChangePassword && user.tempPasswordExpiresAt && user.tempPasswordExpiresAt < new Date()) {
      await db.insert(loginAttempts).values({ email: user.email, ipAddress: ip, userAgent: ua, success: false, suspicious: false, reason: 'temp_password_expired' });
      return res.status(403).json({ error: 'Temporary password has expired (24h limit). Request a fresh reset from Super Admin.' });
    }

    let valid = false;
    if (user.role === 'super_admin' && envPasscode && password === envPasscode) {
      valid = true;
    } else if (user.passwordHash) {
      valid = await verifyPassword(password, user.passwordHash);
    }

    if (!valid) {
      const policyRow = await db.select().from(siteSettings).where(eq(siteSettings.key, 'security_policy')).limit(1);
      const policy = (policyRow[0]?.value ?? {}) as Record<string, unknown>;
      const maxAttempts = Number(policy.maxFailedLoginAttempts || 5);
      const lockMinutes = Number(policy.lockoutDurationMinutes || 15);
      const nextFails = user.failedLoginAttempts + 1;
      const shouldLock = nextFails >= maxAttempts;

      await db
        .update(users)
        .set({
          failedLoginAttempts: shouldLock ? 0 : nextFails,
          lockedUntil: shouldLock ? new Date(Date.now() + lockMinutes * 60_000) : null,
        })
        .where(eq(users.id, user.id));

      await db.insert(loginAttempts).values({
        email: user.email,
        ipAddress: ip,
        userAgent: ua,
        success: false,
        suspicious: nextFails >= 3,
        reason: shouldLock ? 'account_locked_invalid_password' : 'invalid_password',
      });

      return res.status(401).json({
        error: shouldLock
          ? `Too many failed attempts. Account locked for ${lockMinutes} minutes.`
          : 'Invalid login credentials.',
      });
    }

    // Transparently upgrade legacy hashes (bcrypt/scrypt) to Argon2id upon valid login
    let upgradedHash: string | undefined;
    if (user.passwordHash && !user.passwordHash.startsWith('$argon2id$')) {
      upgradedHash = await hashPassword(password);
    }

    const suspiciousNewIp = Boolean(user.lastLoginIp && user.lastLoginIp !== ip);
    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: ip,
        ...(upgradedHash ? { passwordHash: upgradedHash } : {}),
      })
      .where(eq(users.id, user.id));

    await db.insert(loginAttempts).values({
      email: user.email,
      ipAddress: ip,
      userAgent: ua,
      success: true,
      suspicious: suspiciousNewIp,
      reason: suspiciousNewIp ? 'new_ip_login_verified' : 'password_verified',
    });

    if (user.twoFactorEnabled) {
      const challengeId = crypto.randomUUID();
      const otpCode = String(crypto.randomInt(100000, 999999));
      twoFactorChallenges.set(challengeId, {
        userId: user.id,
        code: otpCode,
        expiresAt: Date.now() + 5 * 60_000,
        attempts: 0,
      });
      return res.json({
        requires2FA: true,
        challengeId,
        ...(process.env.NODE_ENV !== 'production' ? { previewOtpHint: otpCode } : {}),
        message: 'Two-factor verification code generated. You may also use a backup recovery code.',
      });
    }

    const { token } = await createServerSession(req, res, user, rememberSession);
    await logAudit(user.id, user.email, 'USER_LOGIN', 'user', user.id, `code=${user.userCode}`);

    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        userCode: user.userCode,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        department: user.department,
        designation: user.designation,
        assignedResponsibilities: user.assignedResponsibilities,
        districtId: user.districtId,
        franchiseId: user.franchiseId,
        mustChangePassword: user.mustChangePassword,
        twoFactorEnabled: user.twoFactorEnabled,
        customPermissions: user.customPermissions,
        permissionMatrix: user.permissionMatrix,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Sign in failed.' });
  }
});

app.post('/api/auth/verify-2fa', rateLimit('verify_2fa', 15, 60_000), async (req, res) => {
  try {
    const challengeId = sanitizeText(req.body?.challengeId, 80);
    const code = sanitizeText(req.body?.code, 30);
    const rememberSession = req.body?.rememberSession !== false;
    const entry = twoFactorChallenges.get(challengeId);
    if (!entry || entry.expiresAt < Date.now()) {
      if (entry) twoFactorChallenges.delete(challengeId);
      return res.status(401).json({ error: 'Invalid or expired two-factor verification code.' });
    }

    const found = await db.select().from(users).where(eq(users.id, entry.userId)).limit(1);
    if (found.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const user = found[0];

    let verified = entry.code === code;
    let usedRecovery = false;
    if (!verified && Array.isArray(user.recoveryCodesHash) && user.recoveryCodesHash.length > 0) {
      const codeHash = sha256Hex(code.toUpperCase());
      const idx = user.recoveryCodesHash.indexOf(codeHash);
      if (idx !== -1) {
        verified = true;
        usedRecovery = true;
        const remainingCodes = user.recoveryCodesHash.filter((_, i) => i !== idx);
        await db.update(users).set({ recoveryCodesHash: remainingCodes }).where(eq(users.id, user.id));
      }
    }

    if (!verified) {
      entry.attempts += 1;
      if (entry.attempts >= 5) {
        twoFactorChallenges.delete(challengeId);
      }
      return res.status(401).json({ error: 'Invalid or expired two-factor / recovery code.' });
    }
    twoFactorChallenges.delete(challengeId);

    const { token } = await createServerSession(req, res, user, rememberSession);
    await logAudit(user.id, user.email, usedRecovery ? 'ADMIN_RECOVERY_CODE_LOGIN' : 'ADMIN_2FA_LOGIN', 'user', user.id);

    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        userCode: user.userCode,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        department: user.department,
        designation: user.designation,
        assignedResponsibilities: user.assignedResponsibilities,
        districtId: user.districtId,
        franchiseId: user.franchiseId,
        mustChangePassword: user.mustChangePassword,
        twoFactorEnabled: user.twoFactorEnabled,
        customPermissions: user.customPermissions,
        permissionMatrix: user.permissionMatrix,
      },
    });
  } catch (err) {
    console.error('2FA verify error:', err);
    res.status(500).json({ error: 'Unable to verify two-factor code.' });
  }
});

app.post('/api/auth/demo-preview', rateLimit('demo_preview', 30, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const uid = sanitizeText(req.body?.uid, 60);
    const allowedRoles = ['student', 'staff', 'franchise', 'district_coordinator'];
    const found = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (found.length === 0 || !found[0].isSample || !allowedRoles.includes(found[0].role)) {
      return res.status(403).json({ error: 'Requested preview profile is not available.' });
    }
    const user = found[0];
    const { token } = await createServerSession(req, res, user, false);
    res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        userCode: user.userCode,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        role: user.role,
        department: user.department,
        designation: user.designation,
        assignedResponsibilities: user.assignedResponsibilities,
        districtId: user.districtId,
        franchiseId: user.franchiseId,
        mustChangePassword: false,
        permissionMatrix: user.permissionMatrix,
        isSample: true,
      },
    });
  } catch (err) {
    console.error('Demo preview error:', err);
    res.status(500).json({ error: 'Unable to open preview portal.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.json({ user: req.authUser });
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const policy = validatePasswordPolicy(newPassword);
    if (!policy.valid) {
      return res.status(400).json({ error: policy.errors.join(' ') });
    }

    const existingRows = await db.select().from(users).where(eq(users.id, req.authUser!.id)).limit(1);
    if (existingRows.length === 0) return res.status(404).json({ error: 'User not found.' });
    const existing = existingRows[0];

    if (!existing.mustChangePassword && currentPassword && existing.passwordHash) {
      const ok = await verifyPassword(currentPassword, existing.passwordHash);
      if (!ok) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
    }

    if (await isPasswordInHistory(newPassword, existing.passwordHistory || [])) {
      return res.status(400).json({ error: 'You cannot reuse any of your last 5 passwords.' });
    }

    const newHash = await hashPassword(newPassword);
    const nextHistory = [...(existing.passwordHistory || []), newHash].slice(-5);

    await db
      .update(users)
      .set({
        passwordHash: newHash,
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
        passwordChangedAt: new Date(),
        passwordHistory: nextHistory,
      })
      .where(eq(users.id, req.authUser!.id));

    await db.insert(passwordResetHistory).values({
      targetUserId: existing.id,
      targetEmail: existing.email,
      targetUserCode: existing.userCode || '',
      resetType: existing.mustChangePassword ? 'first_login_change' : 'user_change',
      performedBy: existing.email,
      ipAddress: req.ip || '',
      notes: existing.mustChangePassword ? 'Mandatory first-login temporary password updated.' : 'User changed account password.',
    });

    await logAudit(req.authUser!.id, req.authUser!.email, 'PASSWORD_CHANGED', 'user', req.authUser!.id);
    res.json({ message: 'Password updated successfully with Argon2id security.', mustChangePassword: false });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Unable to update password.' });
  }
});

// ==================== STUDENT PORTAL ROUTES ====================

app.get('/api/student/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const user = req.authUser!;
    const myApps = await db
      .select({
        id: applications.id,
        applicationId: applications.applicationId,
        courseId: applications.courseId,
        courseTitle: courses.title,
        courseCategory: courses.category,
        districtName: applications.districtName,
        status: applications.status,
        remarks: applications.remarks,
        createdAt: applications.createdAt,
      })
      .from(applications)
      .innerJoin(courses, eq(applications.courseId, courses.id))
      .where(or(eq(applications.userId, user.id), eq(applications.email, user.email)))
      .orderBy(desc(applications.id));

    const myEnrollments = await db
      .select({
        id: students.id,
        enrollmentNo: students.enrollmentNo,
        registrationNo: students.registrationNo,
        admissionNo: students.admissionNo,
        rollNumber: students.rollNumber,
        courseCode: students.courseCode,
        academicSession: students.academicSession,
        centreCode: students.centreCode,
        fatherName: students.fatherName,
        motherName: students.motherName,
        dob: students.dob,
        gender: students.gender,
        address: students.address,
        districtName: students.districtName,
        state: students.state,
        pinCode: students.pinCode,
        mobile: students.mobile,
        email: students.email,
        qualification: students.qualification,
        photoData: students.photoData,
        signatureData: students.signatureData,
        courseId: students.courseId,
        courseTitle: courses.title,
        courseCategory: courses.category,
        courseMode: courses.mode,
        duration: courses.duration,
        batchName: students.batchName,
        admissionDate: students.admissionDate,
        attendancePercent: students.attendancePercent,
        feeTotal: students.feeTotal,
        feePaid: students.feePaid,
        status: students.status,
        idCardIssued: students.idCardIssued,
        admitCardIssued: students.admitCardIssued,
      })
      .from(students)
      .innerJoin(courses, eq(students.courseId, courses.id))
      .where(and(eq(students.userId, user.id), eq(students.isDeleted, false)));

    const studentIds = myEnrollments.map((s) => s.id);
    const courseIds = myEnrollments.map((s) => s.courseId);

    const [allMaterials, allExams, allPayments, allCerts, allMigs, allAttendance, allAssignments, myTickets, allNotices, userSecRow] =
      await Promise.all([
        db.select().from(studyMaterials).orderBy(desc(studyMaterials.id)),
        db.select().from(examsAndResults).orderBy(desc(examsAndResults.id)),
        db.select().from(payments).where(eq(payments.userId, user.id)).orderBy(desc(payments.id)),
        db.select().from(certificates).orderBy(desc(certificates.id)),
        db.select().from(migrationCertificates).orderBy(desc(migrationCertificates.id)),
        db.select().from(attendanceLogs).orderBy(desc(attendanceLogs.id)),
        db.select().from(assignments).orderBy(desc(assignments.id)),
        db.select().from(supportTickets).where(eq(supportTickets.userId, user.id)).orderBy(desc(supportTickets.id)),
        db.select().from(notifications).where(eq(notifications.isActive, true)).orderBy(desc(notifications.id)),
        db.select({ recoveryCodesHash: users.recoveryCodesHash }).from(users).where(eq(users.id, user.id)).limit(1),
      ]);

    res.json({
      profile: user,
      recoveryCodesCount: Array.isArray(userSecRow[0]?.recoveryCodesHash) ? userSecRow[0].recoveryCodesHash.length : 0,
      applications: myApps,
      enrollments: myEnrollments,
      materials: allMaterials.filter((m) => courseIds.includes(m.courseId)),
      exams: allExams.filter((e) => studentIds.includes(e.studentId)),
      payments: allPayments,
      certificates: allCerts.filter((c) => studentIds.includes(c.studentId)),
      migrations: allMigs.filter((m) => studentIds.includes(m.studentId)),
      attendance: allAttendance.filter((a) => studentIds.includes(a.studentId)),
      assignments: allAssignments.filter((a) => studentIds.includes(a.studentId)),
      tickets: myTickets,
      notifications: allNotices.slice(0, 10),
    });
  } catch (err) {
    console.error('Student dashboard error:', err);
    res.status(500).json({ error: 'Failed to load student dashboard.' });
  }
});

app.post('/api/student/pay-fee', requireAuth, async (req: AuthRequest, res) => {
  try {
    const studentId = Number(req.body?.studentId);
    const amountInr = Number(req.body?.amountInr);
    const paymentMode = sanitizeText(req.body?.paymentMode || 'Razorpay / UPI', 60);
    const feeType = sanitizeText(req.body?.feeType || 'Tuition Installment', 60);

    if (!Number.isInteger(studentId) || amountInr <= 0 || amountInr > 500000) {
      return res.status(400).json({ error: 'Invalid payment amount or student enrollment.' });
    }

    const found = await db
      .select()
      .from(students)
      .where(and(eq(students.id, studentId), eq(students.userId, req.authUser!.id)))
      .limit(1);
    if (found.length === 0) {
      return res.status(404).json({ error: 'Enrollment record not found.' });
    }

    const student = found[0];
    const remaining = Math.max(0, student.feeTotal - student.feePaid);
    if (amountInr > remaining && remaining > 0) {
      return res.status(400).json({ error: `Payment exceeds remaining balance (INR ${remaining}).` });
    }

    let commissionInr = 0;
    if (student.franchiseId) {
      const f = await db.select().from(franchises).where(eq(franchises.id, student.franchiseId)).limit(1);
      if (f.length > 0 && f[0].commissionRate > 0) {
        commissionInr = Math.round((amountInr * f[0].commissionRate) / 100);
      }
    }

    const receiptNo = `RCPT-${Date.now().toString().slice(-6)}-${crypto.randomInt(10, 99)}`;
    const transactionRef = `TXN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    const payment = await db
      .insert(payments)
      .values({
        receiptNo,
        studentId: student.id,
        userId: req.authUser!.id,
        districtId: student.districtId,
        franchiseId: student.franchiseId,
        amountInr,
        paymentMode,
        transactionRef,
        feeType,
        status: 'paid',
        commissionInr,
      })
      .returning();

    await db
      .update(students)
      .set({ feePaid: student.feePaid + amountInr })
      .where(eq(students.id, student.id));

    await logAudit(req.authUser!.id, req.authUser!.email, 'FEE_PAID', 'payment', receiptNo, `INR ${amountInr}`);

    res.status(201).json({ payment: payment[0], message: 'Fee payment verified and receipt issued.' });
  } catch (err) {
    console.error('Fee payment error:', err);
    res.status(500).json({ error: 'Payment processing failed.' });
  }
});

app.post('/api/student/assignments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const studentId = Number(req.body?.studentId);
    const title = sanitizeText(req.body?.title, 160);
    const submissionNotes = sanitizeText(req.body?.submissionNotes, 600);
    const fileName = sanitizeText(req.body?.fileName || 'assignment.pdf', 120);

    const found = await db
      .select()
      .from(students)
      .where(and(eq(students.id, studentId), eq(students.userId, req.authUser!.id)))
      .limit(1);
    if (found.length === 0) {
      return res.status(404).json({ error: 'Enrollment not found.' });
    }
    if (!title || !submissionNotes) {
      return res.status(400).json({ error: 'Assignment title and notes are required.' });
    }

    const inserted = await db
      .insert(assignments)
      .values({
        studentId,
        courseId: found[0].courseId,
        title,
        submissionNotes,
        fileName,
        status: 'submitted',
      })
      .returning();
    res.status(201).json({ assignment: inserted[0] });
  } catch (err) {
    console.error('Assignment error:', err);
    res.status(500).json({ error: 'Failed to submit assignment.' });
  }
});

app.post('/api/tickets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const subject = sanitizeText(req.body?.subject, 160);
    const category = sanitizeText(req.body?.category || 'General Query', 60);
    const message = sanitizeText(req.body?.message, 1000);
    if (!subject || !message) {
      return res.status(400).json({ error: 'Subject and message are required.' });
    }
    const ticketNo = `TKT-${Date.now().toString().slice(-5)}-${crypto.randomInt(10, 99)}`;
    const inserted = await db
      .insert(supportTickets)
      .values({
        ticketNo,
        userId: req.authUser!.id,
        role: req.authUser!.role,
        subject,
        category,
        message,
        districtId: req.authUser!.districtId,
      })
      .returning();
    res.status(201).json({ ticket: inserted[0] });
  } catch (err) {
    console.error('Ticket create error:', err);
    res.status(500).json({ error: 'Failed to create support ticket.' });
  }
});

// ==================== FRANCHISE PARTNER PORTAL ====================

app.get(
  '/api/franchise/dashboard',
  requireAuth,
  requireRole(['franchise', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const user = req.authUser!;
      let franchiseRow;
      if (user.franchiseId) {
        const f = await db.select().from(franchises).where(eq(franchises.id, user.franchiseId)).limit(1);
        franchiseRow = f[0];
      } else {
        const f = await db.select().from(franchises).where(eq(franchises.email, user.email)).limit(1);
        franchiseRow = f[0];
      }

      const fId = franchiseRow?.id;
      const [centreStudents, centreApps, centrePayments, centreCerts, centreTickets, notices, allExams] = await Promise.all([
        fId
          ? db
              .select({
                id: students.id,
                enrollmentNo: students.enrollmentNo,
                registrationNo: students.registrationNo,
                rollNumber: students.rollNumber,
                courseCode: students.courseCode,
                academicSession: students.academicSession,
                centreCode: students.centreCode,
                fatherName: students.fatherName,
                dob: students.dob,
                mobile: students.mobile,
                photoData: students.photoData,
                attendancePercent: students.attendancePercent,
                fullName: users.fullName,
                courseTitle: courses.title,
                feeTotal: students.feeTotal,
                feePaid: students.feePaid,
                status: students.status,
                admissionDate: students.admissionDate,
              })
              .from(students)
              .innerJoin(users, eq(students.userId, users.id))
              .innerJoin(courses, eq(students.courseId, courses.id))
              .where(and(eq(students.franchiseId, fId), eq(students.isDeleted, false)))
              .orderBy(desc(students.id))
          : Promise.resolve([]),
        fId
          ? db
              .select({
                id: applications.id,
                applicationId: applications.applicationId,
                fullName: applications.fullName,
                mobile: applications.mobile,
                courseTitle: courses.title,
                status: applications.status,
                createdAt: applications.createdAt,
              })
              .from(applications)
              .innerJoin(courses, eq(applications.courseId, courses.id))
              .where(eq(applications.franchiseId, fId))
              .orderBy(desc(applications.id))
          : Promise.resolve([]),
        fId ? db.select().from(payments).where(eq(payments.franchiseId, fId)).orderBy(desc(payments.id)) : Promise.resolve([]),
        fId ? db.select().from(certificates).where(eq(certificates.franchiseId, fId)).orderBy(desc(certificates.id)) : Promise.resolve([]),
        db.select().from(supportTickets).where(eq(supportTickets.userId, user.id)).orderBy(desc(supportTickets.id)),
        db.select().from(notifications).where(eq(notifications.isActive, true)).orderBy(desc(notifications.id)),
        db.select().from(examsAndResults).orderBy(desc(examsAndResults.id)),
      ]);

      const centreStudentIds = new Set(centreStudents.map((s) => s.id));
      const centreExams = allExams.filter((ex) => centreStudentIds.has(ex.studentId));

      res.json({
        franchise: franchiseRow ?? null,
        students: centreStudents,
        applications: centreApps,
        payments: centrePayments,
        certificates: centreCerts,
        exams: centreExams,
        tickets: centreTickets,
        notifications: notices.slice(0, 8),
      });
    } catch (err) {
      console.error('Franchise dashboard error:', err);
      res.status(500).json({ error: 'Unable to load franchise dashboard.' });
    }
  }
);

app.post(
  '/api/franchise/request-certificate',
  requireAuth,
  requireRole(['franchise', 'district_coordinator', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const studentId = Number(req.body?.studentId);
      const grade = sanitizeText(req.body?.grade || 'A', 10);
      const s = await db
        .select({
          student: students,
          user: users,
          course: courses,
        })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .innerJoin(courses, eq(students.courseId, courses.id))
        .where(eq(students.id, studentId))
        .limit(1);

      if (s.length === 0) {
        return res.status(404).json({ error: 'Student not found.' });
      }
      const { student, user, course } = s[0];
      if (req.authUser!.role === 'franchise' && student.franchiseId !== req.authUser!.franchiseId) {
        return res.status(403).json({ error: 'You may only request certificates for students enrolled at your centre.' });
      }
      const certificateNo = `SPEI-CERT-2026-${crypto.randomInt(1000, 9999)}`;
      const verificationHash = `VRF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const inserted = await db
        .insert(certificates)
        .values({
          certificateNo,
          verificationHash,
          studentId: student.id,
          courseId: course.id,
          districtId: student.districtId,
          franchiseId: student.franchiseId,
          studentName: user.fullName,
          courseTitle: course.title,
          grade,
          issueDate: new Date().toISOString().slice(0, 10),
          status: 'requested', // Requires HQ Admin approval!
        })
        .returning();

      await logAudit(req.authUser!.id, req.authUser!.email, 'CERTIFICATE_REQUESTED', 'certificate', certificateNo);
      res.status(201).json({ certificate: inserted[0], message: 'Certificate request sent for Head Office authorization.' });
    } catch (err) {
      console.error('Request certificate error:', err);
      res.status(500).json({ error: 'Unable to request certificate.' });
    }
  }
);

// ==================== OFFICE / STAFF PORTAL ====================

app.get(
  '/api/staff/dashboard',
  requireAuth,
  requireRole(['staff', 'office_manager', 'admission_officer', 'district_coordinator', 'admin', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const user = req.authUser!;
      const [apps, studentRows, taskRows, ticketRows, paymentRows, noticeRows, leaveRows, workReportRows] = await Promise.all([
        db
          .select({
            id: applications.id,
            applicationId: applications.applicationId,
            fullName: applications.fullName,
            mobile: applications.mobile,
            email: applications.email,
            districtName: applications.districtName,
            qualification: applications.qualification,
            status: applications.status,
            remarks: applications.remarks,
            courseTitle: courses.title,
            createdAt: applications.createdAt,
          })
          .from(applications)
          .innerJoin(courses, eq(applications.courseId, courses.id))
          .orderBy(desc(applications.id)),
        db
          .select({
            id: students.id,
            enrollmentNo: students.enrollmentNo,
            rollNumber: students.rollNumber,
            fullName: users.fullName,
            email: users.email,
            courseTitle: courses.title,
            attendancePercent: students.attendancePercent,
            feeTotal: students.feeTotal,
            feePaid: students.feePaid,
            status: students.status,
          })
          .from(students)
          .innerJoin(users, eq(students.userId, users.id))
          .innerJoin(courses, eq(students.courseId, courses.id))
          .orderBy(desc(students.id)),
        db.select().from(staffTasks).where(eq(staffTasks.assignedToUserId, user.id)).orderBy(desc(staffTasks.id)),
        db.select().from(supportTickets).orderBy(desc(supportTickets.id)),
        db.select().from(payments).orderBy(desc(payments.id)).limit(30),
        db.select().from(notifications).orderBy(desc(notifications.id)).limit(15),
        db.select().from(staffLeaveRequests).where(eq(staffLeaveRequests.userId, user.id)).orderBy(desc(staffLeaveRequests.id)),
        db.select().from(staffWorkReports).where(eq(staffWorkReports.userId, user.id)).orderBy(desc(staffWorkReports.id)),
      ]);

      res.json({
        applications: apps,
        students: studentRows,
        tasks: taskRows,
        tickets: ticketRows,
        payments: paymentRows,
        notifications: noticeRows,
        leaves: leaveRows,
        workReports: workReportRows,
      });
    } catch (err) {
      console.error('Staff dashboard error:', err);
      res.status(500).json({ error: 'Unable to load staff portal.' });
    }
  }
);

app.post(
  '/api/staff/verify-application',
  requireAuth,
  requireRole(['staff', 'district_coordinator', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.body?.id);
      const status = sanitizeText(req.body?.status, 40);
      const remarks = sanitizeText(req.body?.remarks, 300);
      if (!['under_review', 'document_verified'].includes(status)) {
        return res.status(400).json({ error: 'Staff can mark applications as under_review or document_verified.' });
      }
      const updated = await db
        .update(applications)
        .set({ status, remarks, updatedAt: new Date() })
        .where(eq(applications.id, id))
        .returning();
      if (updated.length === 0) return res.status(404).json({ error: 'Application not found.' });
      await logAudit(req.authUser!.id, req.authUser!.email, 'APPLICATION_VERIFIED', 'application', updated[0].applicationId, status);
      res.json({ application: updated[0] });
    } catch (err) {
      console.error('Verify app error:', err);
      res.status(500).json({ error: 'Failed to update application verification.' });
    }
  }
);

app.post(
  '/api/staff/attendance',
  requireAuth,
  requireRole(['staff', 'district_coordinator', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const studentId = Number(req.body?.studentId);
      const date = sanitizeText(req.body?.date || new Date().toISOString().slice(0, 10), 20);
      const status = sanitizeText(req.body?.status, 20);
      const remarks = sanitizeText(req.body?.remarks || '', 200);
      if (!['present', 'absent', 'late'].includes(status)) {
        return res.status(400).json({ error: 'Invalid attendance status.' });
      }
      await db.insert(attendanceLogs).values({
        studentId,
        date,
        status,
        markedBy: req.authUser!.fullName,
        remarks,
      });

      const logs = await db.select().from(attendanceLogs).where(eq(attendanceLogs.studentId, studentId));
      const presentCount = logs.filter((l) => l.status === 'present' || l.status === 'late').length;
      const pct = logs.length > 0 ? Math.round((presentCount / logs.length) * 100) : 100;
      await db.update(students).set({ attendancePercent: pct }).where(eq(students.id, studentId));

      res.status(201).json({ attendancePercent: pct, message: 'Attendance recorded.' });
    } catch (err) {
      console.error('Attendance error:', err);
      res.status(500).json({ error: 'Unable to mark attendance.' });
    }
  }
);

app.patch(
  '/api/staff/tasks/:id',
  requireAuth,
  requireRole(['staff', 'district_coordinator', 'state_admin', 'super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 30);
      if (!['pending', 'in_progress', 'completed'].includes(status)) {
        return res.status(400).json({ error: 'Invalid task status.' });
      }
      const existingTask = await db.select().from(staffTasks).where(eq(staffTasks.id, id)).limit(1);
      if (existingTask.length === 0) {
        return res.status(404).json({ error: 'Task not found.' });
      }
      if (req.authUser!.role === 'staff' && existingTask[0].assignedToUserId !== req.authUser!.id) {
        return res.status(403).json({ error: 'You can only update tasks assigned to you.' });
      }
      const updated = await db.update(staffTasks).set({ status }).where(eq(staffTasks.id, id)).returning();
      res.json({ task: updated[0] });
    } catch (err) {
      console.error('Task update error:', err);
      res.status(500).json({ error: 'Failed to update task.' });
    }
  }
);

// ==================== ADMIN & DISTRICT COORDINATOR MANAGEMENT PORTAL ====================

app.get(
  '/api/admin/overview',
  requireAuth,
  requireRole([
    'super_admin',
    'admin',
    'state_admin',
    'exam_controller',
    'office_manager',
    'admission_officer',
    'accountant',
    'district_coordinator',
  ]),
  async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const user = req.authUser!;
      const districtFilter = user.role === 'district_coordinator' ? user.districtId : null;

      const [
        allDistricts,
        allCourses,
        allApps,
        allStudents,
        allFranchises,
        allPayments,
        allNotices,
        allGallery,
        allCerts,
        allExams,
        allEnquiries,
        allTickets,
        allUsers,
        allLogs,
        allMaterials,
        settingsRow,
      ] = await Promise.all([
        db.select().from(districts).orderBy(districts.id),
        db.select().from(courses).orderBy(courses.id),
        db
          .select({
            id: applications.id,
            applicationId: applications.applicationId,
            courseId: applications.courseId,
            courseTitle: courses.title,
            districtId: applications.districtId,
            districtName: applications.districtName,
            fullName: applications.fullName,
            mobile: applications.mobile,
            email: applications.email,
            qualification: applications.qualification,
            status: applications.status,
            remarks: applications.remarks,
            isSample: applications.isSample,
            createdAt: applications.createdAt,
          })
          .from(applications)
          .innerJoin(courses, eq(applications.courseId, courses.id))
          .where(eq(applications.isDeleted, false))
          .orderBy(desc(applications.id)),
        db
          .select({
            id: students.id,
            enrollmentNo: students.enrollmentNo,
            registrationNo: students.registrationNo,
            admissionNo: students.admissionNo,
            rollNumber: students.rollNumber,
            courseCode: students.courseCode,
            academicSession: students.academicSession,
            centreCode: students.centreCode,
            fatherName: students.fatherName,
            motherName: students.motherName,
            dob: students.dob,
            mobile: students.mobile,
            districtName: students.districtName,
            photoData: students.photoData,
            idGenerationCount: students.idGenerationCount,
            userId: students.userId,
            fullName: users.fullName,
            email: users.email,
            courseId: students.courseId,
            courseTitle: courses.title,
            districtId: students.districtId,
            franchiseId: students.franchiseId,
            batchName: students.batchName,
            admissionDate: students.admissionDate,
            attendancePercent: students.attendancePercent,
            feeTotal: students.feeTotal,
            feePaid: students.feePaid,
            status: students.status,
          })
          .from(students)
          .innerJoin(users, eq(students.userId, users.id))
          .innerJoin(courses, eq(students.courseId, courses.id))
          .where(eq(students.isDeleted, false))
          .orderBy(desc(students.id)),
        db.select().from(franchises).orderBy(desc(franchises.id)),
        db.select().from(payments).orderBy(desc(payments.id)),
        db.select().from(notifications).orderBy(desc(notifications.id)),
        db.select().from(galleryItems).orderBy(desc(galleryItems.id)),
        db.select().from(certificates).orderBy(desc(certificates.id)),
        db.select().from(examsAndResults).orderBy(desc(examsAndResults.id)),
        db.select().from(enquiries).orderBy(desc(enquiries.id)),
        db.select().from(supportTickets).orderBy(desc(supportTickets.id)),
        db
          .select({
            id: users.id,
            uid: users.uid,
            userCode: users.userCode,
            username: users.username,
            email: users.email,
            fullName: users.fullName,
            phone: users.phone,
            role: users.role,
            department: users.department,
            designation: users.designation,
            assignedResponsibilities: users.assignedResponsibilities,
            districtId: users.districtId,
            franchiseId: users.franchiseId,
            mustChangePassword: users.mustChangePassword,
            lastLoginAt: users.lastLoginAt,
            lastLoginIp: users.lastLoginIp,
            lockedUntil: users.lockedUntil,
            permissionMatrix: users.permissionMatrix,
            customPermissions: users.customPermissions,
            status: users.status,
            isSample: users.isSample,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(desc(users.id)),
        db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(40),
        db.select().from(studyMaterials).orderBy(desc(studyMaterials.id)),
        db.select().from(siteSettings).where(eq(siteSettings.key, 'institution_profile')).limit(1),
      ]);

      const districtNameForFilter = districtFilter
        ? allDistricts.find((d) => d.id === districtFilter)?.name?.toLowerCase() || ''
        : '';

      const scopedApps = districtFilter ? allApps.filter((a) => a.districtId === districtFilter) : allApps;
      const scopedStudents = districtFilter ? allStudents.filter((s) => s.districtId === districtFilter) : allStudents;
      const scopedFranchises = districtFilter ? allFranchises.filter((f) => f.districtId === districtFilter) : allFranchises;
      const scopedPayments = districtFilter ? allPayments.filter((p) => p.districtId === districtFilter) : allPayments;
      const scopedEnquiries = districtFilter && districtNameForFilter
        ? allEnquiries.filter((e) => e.districtName.toLowerCase() === districtNameForFilter)
        : allEnquiries;
      const scopedTickets = districtFilter ? allTickets.filter((t) => t.districtId === districtFilter) : allTickets;
      const scopedUsers = districtFilter ? allUsers.filter((u) => u.districtId === districtFilter) : allUsers;

      const totalRevenue = scopedPayments.filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amountInr, 0);
      const pendingFees = scopedStudents.reduce((sum, s) => sum + Math.max(0, s.feeTotal - s.feePaid), 0);

      // District-wise analytics summary
      const districtReport = allDistricts.map((d) => {
        const dStudents = allStudents.filter((s) => s.districtId === d.id);
        const dApps = allApps.filter((a) => a.districtId === d.id);
        const dCenters = allFranchises.filter((f) => f.districtId === d.id && f.status === 'approved');
        const dRevenue = allPayments
          .filter((p) => p.districtId === d.id && p.status === 'paid')
          .reduce((sum, p) => sum + p.amountInr, 0);
        return {
          districtId: d.id,
          code: d.code,
          name: d.name,
          state: d.state,
          isHeadOffice: d.isHeadOffice,
          coordinatorName: d.coordinatorName,
          centresCount: dCenters.length,
          applicationsCount: dApps.length,
          studentsCount: dStudents.length,
          revenueInr: dRevenue,
        };
      });

      const hideExamsForAccountant = user.role === 'accountant';
      const hidePaymentsForExamController = user.role === 'exam_controller';

      res.json({
        kpis: {
          totalStudents: scopedStudents.length,
          totalApplications: scopedApps.length,
          approvedAdmissions: scopedApps.filter((a) => a.status === 'approved').length,
          pendingApplications: scopedApps.filter((a) => ['submitted', 'under_review', 'document_verified'].includes(a.status)).length,
          totalCourses: allCourses.length,
          totalStaff: scopedUsers.filter((u) => ['staff', 'office_manager', 'admission_officer', 'accountant', 'exam_controller', 'district_coordinator', 'admin', 'state_admin', 'super_admin'].includes(u.role)).length,
          totalFranchises: scopedFranchises.filter((f) => f.status === 'approved').length,
          pendingFranchises: scopedFranchises.filter((f) => f.status === 'pending').length,
          totalRevenue: hidePaymentsForExamController ? 0 : totalRevenue,
          pendingPayments: hidePaymentsForExamController ? 0 : pendingFees,
        },
        districtReport,
        districts: allDistricts,
        courses: allCourses,
        applications: scopedApps,
        students: scopedStudents,
        franchises: scopedFranchises,
        payments: hidePaymentsForExamController ? [] : scopedPayments,
        notifications: allNotices,
        gallery: allGallery,
        certificates: hideExamsForAccountant ? [] : allCerts,
        exams: hideExamsForAccountant ? [] : allExams,
        enquiries: scopedEnquiries,
        tickets: scopedTickets,
        users: scopedUsers,
        auditLogs: allLogs,
        materials: allMaterials,
        settings: settingsRow[0]?.value ?? {},
      });
    } catch (err) {
      console.error('Admin overview error:', err);
      res.status(500).json({ error: 'Unable to load management dashboard.' });
    }
  }
);

// Admin: Approve/Reject Application -> Auto-enroll student & issue temporary student credentials on approval!
app.patch(
  '/api/admin/applications/:id',
  requireAuth,
  requireModulePermission('admissions', 'approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 40);
      const remarks = sanitizeText(req.body?.remarks || '', 300);

      if (!['submitted', 'under_review', 'document_verified', 'approved', 'rejected'].includes(status)) {
        return res.status(400).json({ error: 'Invalid application status.' });
      }

      const appRows = await db.select().from(applications).where(eq(applications.id, id)).limit(1);
      if (appRows.length === 0) return res.status(404).json({ error: 'Application not found.' });
      const application = appRows[0];
      if (req.authUser!.role === 'district_coordinator' && req.authUser!.districtId && application.districtId !== req.authUser!.districtId) {
        return res.status(403).json({ error: 'District coordinator can only manage applications in their assigned district.' });
      }

      const updatedApp = await db
        .update(applications)
        .set({
          status,
          remarks: remarks || (status === 'approved' ? 'Admission approved and Student ID generated.' : application.remarks),
          updatedAt: new Date(),
        })
        .where(eq(applications.id, id))
        .returning();

      let generatedStudentCredentials: {
        userCode: string;
        username: string;
        email: string;
        studentId: string;
        rollNumber: string;
        temporaryPasswordOnce: string;
      } | null = null;

      // Auto-create Student Enrollment & User Login when approved if not already enrolled
      if (status === 'approved') {
        const existingEnrollment = await db
          .select()
          .from(students)
          .where(eq(students.applicationId, application.id))
          .limit(1);

        if (existingEnrollment.length === 0) {
          let targetUserId = application.userId;
          let tempPwdOnce = '';
          let userCodeVal = '';
          let usernameVal = '';

          if (!targetUserId) {
            const byEmail = await db.select().from(users).where(eq(users.email, application.email)).limit(1);
            if (byEmail.length > 0) {
              targetUserId = byEmail[0].id;
              userCodeVal = byEmail[0].userCode;
              usernameVal = byEmail[0].username;
            } else {
              userCodeVal = await generateNextUserCode('student');
              usernameVal = await generateUniqueUsername(application.fullName);
              tempPwdOnce = generateStrongTempPassword();
              const pwdHash = await hashPassword(tempPwdOnce);
              const newUser = await db
                .insert(users)
                .values({
                  uid: `student_${crypto.randomUUID()}`,
                  userCode: userCodeVal,
                  username: usernameVal,
                  email: application.email,
                  fullName: application.fullName,
                  phone: application.mobile,
                  role: 'student',
                  department: 'Student Portal',
                  designation: 'Enrolled Student',
                  districtId: application.districtId,
                  franchiseId: application.franchiseId,
                  passwordHash: pwdHash,
                  mustChangePassword: true,
                  tempPasswordExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
                  passwordHistory: [pwdHash],
                  permissionMatrix: DEFAULT_ROLE_PERMISSION_MATRIX.student,
                  status: 'active',
                  createdBy: req.authUser!.email,
                })
                .returning();
              targetUserId = newUser[0].id;
              await db.insert(passwordResetHistory).values({
                targetUserId,
                targetEmail: application.email,
                targetUserCode: userCodeVal,
                resetType: 'admin_temp_password',
                performedBy: req.authUser!.email,
                ipAddress: req.ip || '',
                notes: `Auto-provisioned upon approval of application ${application.applicationId}`,
              });
            }
            await db.update(applications).set({ userId: targetUserId }).where(eq(applications.id, application.id));
          }

          const courseRow = await db.select().from(courses).where(eq(courses.id, application.courseId)).limit(1);
          const fees = courseRow[0]?.feesInr ?? 5000;
          const courseCode = courseRow[0]?.courseCode || 'SPI-GEN';
          let centreCode = 'DHB-HQ';
          if (application.franchiseId) {
            const fRow = await db.select().from(franchises).where(eq(franchises.id, application.franchiseId)).limit(1);
            if (fRow[0]?.centerCode) centreCode = fRow[0].centerCode;
          } else {
            centreCode = `${application.districtName.slice(0, 3).toUpperCase()}-CTR`;
          }

          const generatedIds = await generateNextStudentId(application.districtName, centreCode);
          const rollNumber = `SPEI-${courseCode.replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase()}-${crypto.randomInt(10000, 99999)}`;

          const enrolled = await db
            .insert(students)
            .values({
              enrollmentNo: generatedIds.studentId,
              registrationNo: generatedIds.registrationNo,
              admissionNo: generatedIds.admissionNo,
              rollNumber,
              courseCode,
              academicSession: generatedIds.session,
              centreCode,
              fatherName: application.fatherName,
              motherName: application.motherName,
              dob: application.dob,
              gender: application.gender,
              address: application.address,
              districtName: application.districtName,
              state: application.state,
              pinCode: application.pinCode,
              mobile: application.mobile,
              email: application.email,
              qualification: application.qualification,
              photoData: application.photoData,
              signatureData: application.signatureData,
              idGenerationCount: 1,
              userId: targetUserId,
              applicationId: application.id,
              courseId: application.courseId,
              districtId: application.districtId,
              franchiseId: application.franchiseId,
              admissionDate: new Date().toISOString().slice(0, 10),
              feeTotal: fees,
              feePaid: 0,
              status: 'active',
            })
            .returning();

          await db.insert(examsAndResults).values({
            studentId: enrolled[0].id,
            courseId: application.courseId,
            examName: `${courseRow[0]?.title ?? 'Program'} Assessment`,
            academicSession: generatedIds.session,
            examDate: '2027-02-15',
            examTiming: '10:00 AM – 01:00 PM IST',
            examCenter: `${application.districtName} Authorized Centre`,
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

          if (tempPwdOnce) {
            generatedStudentCredentials = {
              userCode: userCodeVal,
              username: usernameVal,
              email: application.email,
              studentId: generatedIds.studentId,
              rollNumber,
              temporaryPasswordOnce: tempPwdOnce,
            };
          }
        }
      }

      await logAudit(req.authUser!.id, req.authUser!.email, `APPLICATION_${status.toUpperCase()}`, 'application', application.applicationId);
      res.json({ application: updatedApp[0], generatedStudentCredentials });
    } catch (err) {
      console.error('Admin app update error:', err);
      res.status(500).json({ error: 'Unable to update application status.' });
    }
  }
);

// Admin: Franchise Approve / Reject / Suspend -> Auto-provision Franchise Owner account
app.patch(
  '/api/admin/franchises/:id',
  requireAuth,
  requireModulePermission('franchises', 'approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 30);
      const commissionRate = req.body?.commissionRate !== undefined ? Number(req.body.commissionRate) : undefined;
      if (!['pending', 'approved', 'rejected', 'suspended'].includes(status)) {
        return res.status(400).json({ error: 'Invalid franchise status.' });
      }

      const existing = await db.select().from(franchises).where(eq(franchises.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'Franchise not found.' });
      if (req.authUser!.role === 'district_coordinator' && req.authUser!.districtId && existing[0].districtId !== req.authUser!.districtId) {
        return res.status(403).json({ error: 'District coordinator can only manage centres in their assigned district.' });
      }

      let franchiseCodeId = existing[0].franchiseCodeId;
      let ownerUserId = existing[0].ownerUserId;
      let generatedFranchiseCredentials: {
        franchiseCodeId: string;
        centerCode: string;
        username: string;
        email: string;
        temporaryPasswordOnce: string;
      } | null = null;

      if (status === 'approved') {
        if (!franchiseCodeId) {
          franchiseCodeId = await generateNextUserCode('franchise', existing[0].districtName.slice(0, 3).toUpperCase());
        }
        const partnerUser = await db.select().from(users).where(eq(users.email, existing[0].email)).limit(1);
        if (partnerUser.length > 0) {
          ownerUserId = partnerUser[0].id;
          await db
            .update(users)
            .set({
              role: 'franchise',
              userCode: partnerUser[0].userCode || franchiseCodeId,
              franchiseId: existing[0].id,
              districtId: existing[0].districtId,
              department: 'Franchise Partner Network',
              designation: 'Franchise Centre Owner',
              status: 'active',
            })
            .where(eq(users.id, partnerUser[0].id));
        } else {
          const username = await generateUniqueUsername(existing[0].organizationName);
          const tempPwdOnce = generateStrongTempPassword();
          const pwdHash = await hashPassword(tempPwdOnce);
          const created = await db
            .insert(users)
            .values({
              uid: `franchise_${crypto.randomUUID()}`,
              userCode: franchiseCodeId,
              username,
              email: existing[0].email,
              fullName: existing[0].applicantName,
              phone: existing[0].mobile,
              role: 'franchise',
              department: 'Franchise Partner Network',
              designation: 'Franchise Centre Owner',
              assignedResponsibilities: `Manage authorised centre ${existing[0].centerCode} (${existing[0].districtName})`,
              districtId: existing[0].districtId,
              franchiseId: existing[0].id,
              passwordHash: pwdHash,
              mustChangePassword: true,
              tempPasswordExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
              passwordHistory: [pwdHash],
              permissionMatrix: DEFAULT_ROLE_PERMISSION_MATRIX.franchise,
              status: 'active',
              createdBy: req.authUser!.email,
            })
            .returning();
          ownerUserId = created[0].id;
          await db.insert(passwordResetHistory).values({
            targetUserId: ownerUserId,
            targetEmail: existing[0].email,
            targetUserCode: franchiseCodeId,
            resetType: 'admin_temp_password',
            performedBy: req.authUser!.email,
            ipAddress: req.ip || '',
            notes: `Auto-provisioned Franchise Owner account for centre ${existing[0].centerCode}`,
          });
          generatedFranchiseCredentials = {
            franchiseCodeId,
            centerCode: existing[0].centerCode,
            username,
            email: existing[0].email,
            temporaryPasswordOnce: tempPwdOnce,
          };
        }
      } else if (status === 'suspended' || status === 'rejected') {
        const linkedUsers = await db.select().from(users).where(eq(users.franchiseId, id));
        for (const lu of linkedUsers) {
          await db.update(users).set({ status: 'suspended' }).where(eq(users.id, lu.id));
          await db
            .update(userSessions)
            .set({ isActive: false, revokedAt: new Date(), revokedReason: `franchise_${status}` })
            .where(eq(userSessions.userId, lu.id));
        }
      }

      const updated = await db
        .update(franchises)
        .set({
          status,
          franchiseCodeId,
          ownerUserId,
          commissionRate: commissionRate ?? existing[0].commissionRate,
          approvedAt: status === 'approved' ? new Date() : existing[0].approvedAt,
        })
        .where(eq(franchises.id, id))
        .returning();

      await logAudit(req.authUser!.id, req.authUser!.email, `FRANCHISE_${status.toUpperCase()}`, 'franchise', existing[0].centerCode);
      res.json({ franchise: updated[0], generatedFranchiseCredentials });
    } catch (err) {
      console.error('Franchise update error:', err);
      res.status(500).json({ error: 'Unable to update franchise partner.' });
    }
  }
);

// Admin: Courses CRUD
app.post('/api/admin/courses', requireAuth, requireModulePermission('courses', 'add'), async (req: AuthRequest, res) => {
  try {
    const b = req.body ?? {};
    const title = sanitizeText(b.title, 160);
    const category = sanitizeText(b.category, 80);
    const description = sanitizeText(b.description, 1000);
    const eligibility = sanitizeText(b.eligibility, 160);
    const duration = sanitizeText(b.duration, 80);
    const feesInr = Number(b.feesInr);
    const mode = sanitizeText(b.mode || 'Hybrid', 30);
    const admissionRequirements = sanitizeText(b.admissionRequirements || 'Photo ID and Academic Marksheet', 300);
    const authorizedBy = sanitizeText(b.authorizedBy || 'Success Point Educational Institute', 200);
    const syllabus = Array.isArray(b.syllabus) ? b.syllabus.map((s: unknown) => sanitizeText(s, 140)).filter(Boolean) : [];
    const careerOpportunities = Array.isArray(b.careerOpportunities)
      ? b.careerOpportunities.map((s: unknown) => sanitizeText(s, 140)).filter(Boolean)
      : [];

    if (!title || !category || !description || !duration || Number.isNaN(feesInr)) {
      return res.status(400).json({ error: 'Title, category, description, duration, and fees are required.' });
    }

    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48)}-${crypto.randomInt(100, 999)}`;
    const inserted = await db
      .insert(courses)
      .values({
        slug,
        title,
        category,
        description,
        eligibility: eligibility || 'Open',
        duration,
        feesInr,
        mode,
        admissionRequirements,
        syllabus: syllabus.length ? syllabus : ['Core Curriculum Module'],
        careerOpportunities: careerOpportunities.length ? careerOpportunities : ['Career Readiness'],
        authorizedBy,
        featured: Boolean(b.featured),
      })
      .returning();

    await logAudit(req.authUser!.id, req.authUser!.email, 'COURSE_CREATED', 'course', inserted[0].id, title);
    res.status(201).json({ course: inserted[0] });
  } catch (err) {
    console.error('Course create error:', err);
    res.status(500).json({ error: 'Unable to create course.' });
  }
});

app.delete('/api/admin/courses/:id', requireAuth, requireModulePermission('courses', 'delete'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    await db.update(courses).set({ isActive: false }).where(eq(courses.id, id));
    await logAudit(req.authUser!.id, req.authUser!.email, 'COURSE_ARCHIVED', 'course', id);
    res.json({ message: 'Course archived.' });
  } catch (err) {
    console.error('Course archive error:', err);
    res.status(500).json({ error: 'Unable to archive course.' });
  }
});

// Admin: Notifications CRUD
app.post(
  '/api/admin/notifications',
  requireAuth,
  requireModulePermission('notices', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const title = sanitizeText(req.body?.title, 180);
      const category = sanitizeText(req.body?.category || 'Announcement', 40);
      const summary = sanitizeText(req.body?.summary, 300);
      const content = sanitizeText(req.body?.content || summary, 1500);
      const isPinned = Boolean(req.body?.isPinned);
      if (!title || !summary) {
        return res.status(400).json({ error: 'Notification title and summary are required.' });
      }
      const inserted = await db
        .insert(notifications)
        .values({
          title,
          category,
          summary,
          content,
          isPinned,
          publishedBy: req.authUser!.fullName,
          publishedAt: new Date().toISOString().slice(0, 10),
        })
        .returning();
      await logAudit(req.authUser!.id, req.authUser!.email, 'NOTIFICATION_PUBLISHED', 'notification', inserted[0].id, title);
      res.status(201).json({ notification: inserted[0] });
    } catch (err) {
      console.error('Notification create error:', err);
      res.status(500).json({ error: 'Unable to publish notification.' });
    }
  }
);

app.delete(
  '/api/admin/notifications/:id',
  requireAuth,
  requireModulePermission('notices', 'delete'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      await db.delete(notifications).where(eq(notifications.id, id));
      await logAudit(req.authUser!.id, req.authUser!.email, 'NOTIFICATION_DELETED', 'notification', id);
      res.json({ message: 'Notification removed.' });
    } catch (err) {
      console.error('Notification delete error:', err);
      res.status(500).json({ error: 'Unable to delete notification.' });
    }
  }
);

// Admin: Certificates Issue / Approve / Revoke
app.post(
  '/api/admin/certificates',
  requireAuth,
  requireModulePermission('certificates', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const studentId = Number(req.body?.studentId);
      const grade = sanitizeText(req.body?.grade || 'A', 10);
      const s = await db
        .select({ student: students, user: users, course: courses })
        .from(students)
        .innerJoin(users, eq(students.userId, users.id))
        .innerJoin(courses, eq(students.courseId, courses.id))
        .where(eq(students.id, studentId))
        .limit(1);
      if (s.length === 0) return res.status(404).json({ error: 'Student not found.' });

      const certificateNo = `SPEI-CERT-2026-${crypto.randomInt(1000, 9999)}`;
      const verificationHash = `VRF-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      const inserted = await db
        .insert(certificates)
        .values({
          certificateNo,
          verificationHash,
          studentId: s[0].student.id,
          courseId: s[0].course.id,
          districtId: s[0].student.districtId,
          franchiseId: s[0].student.franchiseId,
          studentName: s[0].user.fullName,
          courseTitle: s[0].course.title,
          grade,
          issueDate: new Date().toISOString().slice(0, 10),
          status: 'issued',
        })
        .returning();

      await logAudit(req.authUser!.id, req.authUser!.email, 'CERTIFICATE_ISSUED', 'certificate', certificateNo);
      res.status(201).json({ certificate: inserted[0] });
    } catch (err) {
      console.error('Certificate issue error:', err);
      res.status(500).json({ error: 'Unable to issue certificate.' });
    }
  }
);

app.patch(
  '/api/admin/certificates/:id',
  requireAuth,
  requireModulePermission('certificates', 'approve'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 30);
      if (!['issued', 'requested', 'revoked'].includes(status)) {
        return res.status(400).json({ error: 'Invalid certificate status.' });
      }
      const updated = await db.update(certificates).set({ status }).where(eq(certificates.id, id)).returning();
      await logAudit(req.authUser!.id, req.authUser!.email, `CERTIFICATE_${status.toUpperCase()}`, 'certificate', id);
      res.json({ certificate: updated[0] });
    } catch (err) {
      console.error('Certificate update error:', err);
      res.status(500).json({ error: 'Unable to update certificate.' });
    }
  }
);

// Admin: Publish Exam Result
app.patch(
  '/api/admin/exams/:id',
  requireAuth,
  requireModulePermission('marksheets', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const obtainedMarks = Number(req.body?.obtainedMarks ?? 0);
      const grade = sanitizeText(req.body?.grade || 'A', 10);
      const resultStatus = sanitizeText(req.body?.resultStatus || 'published', 30);
      const updated = await db
        .update(examsAndResults)
        .set({ obtainedMarks, grade, resultStatus })
        .where(eq(examsAndResults.id, id))
        .returning();
      res.json({ exam: updated[0] });
    } catch (err) {
      console.error('Exam update error:', err);
      res.status(500).json({ error: 'Unable to update examination result.' });
    }
  }
);

// Admin: Tickets, Enquiries, Users, Settings, Districts, Gallery, Study Materials
app.patch(
  '/api/admin/tickets/:id',
  requireAuth,
  requireModulePermission('tickets', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 30);
      const adminReply = sanitizeText(req.body?.adminReply || '', 600);
      const updated = await db
        .update(supportTickets)
        .set({ status, adminReply, updatedAt: new Date() })
        .where(eq(supportTickets.id, id))
        .returning();
      res.json({ ticket: updated[0] });
    } catch (err) {
      console.error('Ticket update error:', err);
      res.status(500).json({ error: 'Failed to update ticket.' });
    }
  }
);

app.patch(
  '/api/admin/enquiries/:id',
  requireAuth,
  requireModulePermission('enquiries', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const status = sanitizeText(req.body?.status, 30);
      const updated = await db.update(enquiries).set({ status }).where(eq(enquiries.id, id)).returning();
      res.json({ enquiry: updated[0] });
    } catch (err) {
      console.error('Enquiry update error:', err);
      res.status(500).json({ error: 'Failed to update enquiry.' });
    }
  }
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  requireModulePermission('users', 'manage_users'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      const role = req.body?.role ? sanitizeText(req.body.role, 40) : '';
      const status = req.body?.status ? sanitizeText(req.body.status, 30) : '';
      const allowedRoles = [
        'super_admin',
        'admin',
        'exam_controller',
        'office_manager',
        'admission_officer',
        'accountant',
        'district_coordinator',
        'franchise',
        'staff',
        'student',
        'state_admin',
      ];
      if (role && !allowedRoles.includes(role)) {
        return res.status(400).json({ error: 'Invalid role.' });
      }
      if (role === 'super_admin' && req.authUser!.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Admin may assign Super Admin privileges.' });
      }
      if (status && !['active', 'inactive', 'suspended', 'pending'].includes(status)) {
        return res.status(400).json({ error: 'Invalid user status.' });
      }
      const existing = await db.select().from(users).where(eq(users.id, id)).limit(1);
      if (existing.length === 0) return res.status(404).json({ error: 'User not found.' });
      if (existing[0].role === 'super_admin' && req.authUser!.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only Super Admin may modify another Super Admin account.' });
      }

      const customPermissions = Array.isArray(req.body?.customPermissions)
        ? req.body.customPermissions.map((p: unknown) => sanitizeText(p, 50)).filter(Boolean)
        : existing[0].customPermissions;

      const permissionMatrix =
        req.body?.permissionMatrix && typeof req.body.permissionMatrix === 'object'
          ? req.body.permissionMatrix
          : role && role !== existing[0].role
            ? DEFAULT_ROLE_PERMISSION_MATRIX[role] || existing[0].permissionMatrix
            : existing[0].permissionMatrix;

      const fullName = req.body?.fullName ? sanitizeText(req.body.fullName, 120) : existing[0].fullName;
      const phone = req.body?.phone !== undefined ? sanitizeText(req.body.phone, 20) : existing[0].phone;
      const department = req.body?.department !== undefined ? sanitizeText(req.body.department, 100) : existing[0].department;
      const designation = req.body?.designation !== undefined ? sanitizeText(req.body.designation, 100) : existing[0].designation;
      const assignedResponsibilities =
        req.body?.assignedResponsibilities !== undefined
          ? sanitizeText(req.body.assignedResponsibilities, 400)
          : existing[0].assignedResponsibilities;
      const districtId =
        req.body?.districtId !== undefined ? (req.body.districtId ? Number(req.body.districtId) : null) : existing[0].districtId;
      const franchiseId =
        req.body?.franchiseId !== undefined ? (req.body.franchiseId ? Number(req.body.franchiseId) : null) : existing[0].franchiseId;

      const nextStatus = status || existing[0].status;
      const nextRole = role || existing[0].role;

      const updated = await db
        .update(users)
        .set({
          fullName,
          phone,
          role: nextRole,
          status: nextStatus,
          department,
          designation,
          assignedResponsibilities,
          districtId,
          franchiseId,
          customPermissions,
          permissionMatrix,
        })
        .where(eq(users.id, id))
        .returning({
          id: users.id,
          userCode: users.userCode,
          username: users.username,
          email: users.email,
          fullName: users.fullName,
          phone: users.phone,
          role: users.role,
          department: users.department,
          designation: users.designation,
          assignedResponsibilities: users.assignedResponsibilities,
          districtId: users.districtId,
          franchiseId: users.franchiseId,
          status: users.status,
          customPermissions: users.customPermissions,
          permissionMatrix: users.permissionMatrix,
        });

      // Immediately revoke active sessions when account is suspended/deactivated or role/permissions change
      if (nextStatus === 'suspended' || nextStatus === 'inactive' || nextRole !== existing[0].role || req.body?.permissionMatrix) {
        await db
          .update(userSessions)
          .set({ isActive: false, revokedAt: new Date(), revokedReason: `account_updated_${nextStatus}` })
          .where(eq(userSessions.userId, id));
      }

      await logAudit(req.authUser!.id, req.authUser!.email, 'USER_UPDATED', 'user', id, `role=${updated[0].role}, status=${updated[0].status}`);
      res.json({ user: updated[0] });
    } catch (err) {
      console.error('User update error:', err);
      res.status(500).json({ error: 'Failed to update user.' });
    }
  }
);

app.patch(
  '/api/admin/settings',
  requireAuth,
  requireModulePermission('cms', 'edit'),
  async (req: AuthRequest, res) => {
    try {
      const incoming = req.body ?? {};
      const existing = await db.select().from(siteSettings).where(eq(siteSettings.key, 'institution_profile')).limit(1);
      const merged = {
        ...(existing[0]?.value ?? {}),
        announcementText: sanitizeText(incoming.announcementText, 300),
        phone: sanitizeText(incoming.phone, 40),
        whatsapp: sanitizeText(incoming.whatsapp, 30),
        email: sanitizeText(incoming.email, 120),
        workingHours: sanitizeText(incoming.workingHours, 120),
      };
      await db
        .insert(siteSettings)
        .values({ key: 'institution_profile', value: merged })
        .onConflictDoUpdate({
          target: siteSettings.key,
          set: { value: merged, updatedAt: new Date() },
        });
      await logAudit(req.authUser!.id, req.authUser!.email, 'SETTINGS_UPDATED', 'site_settings', 'institution_profile');
      res.json({ settings: merged });
    } catch (err) {
      console.error('Settings update error:', err);
      res.status(500).json({ error: 'Failed to save website settings.' });
    }
  }
);

app.post(
  '/api/admin/districts',
  requireAuth,
  requireModulePermission('districts', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const name = sanitizeText(b.name, 80);
      const state = sanitizeText(b.state || 'Assam', 60);
      const coordinatorName = sanitizeText(b.coordinatorName, 120);
      const coordinatorEmail = sanitizeText(b.coordinatorEmail, 140);
      const coordinatorPhone = sanitizeText(b.coordinatorPhone, 30);
      const address = sanitizeText(b.address, 250);
      const lat = Number(b.lat || 26.1445);
      const lng = Number(b.lng || 91.7362);
      if (!name || !coordinatorName || !address) {
        return res.status(400).json({ error: 'District name, coordinator, and address are required.' });
      }
      const code = `${state.slice(0, 2).toUpperCase()}-${name.slice(0, 3).toUpperCase()}-${crypto.randomInt(10, 99)}`;
      const inserted = await db
        .insert(districts)
        .values({
          code,
          name,
          state,
          coordinatorName,
          coordinatorEmail,
          coordinatorPhone,
          address,
          lat,
          lng,
          status: 'active',
        })
        .returning();
      res.status(201).json({ district: inserted[0] });
    } catch (err) {
      console.error('District create error:', err);
      res.status(500).json({ error: 'Unable to add district.' });
    }
  }
);

app.post(
  '/api/admin/gallery',
  requireAuth,
  requireModulePermission('gallery', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const title = sanitizeText(req.body?.title, 150);
      const category = sanitizeText(req.body?.category || 'Events', 60);
      const caption = sanitizeText(req.body?.caption, 300);
      const mediaType = req.body?.mediaType === 'video' ? 'video' : 'photo';
      const rawUrl = typeof req.body?.mediaUrl === 'string' ? req.body.mediaUrl.trim() : '';
      const mediaUrl = rawUrl.startsWith('data:image/')
        ? validateUploadedDataUri(rawUrl)
        : rawUrl.startsWith('/src/assets/')
          ? rawUrl
          : '/src/assets/images/seminar_hall_1795701929360.jpg';
      if (!title || !caption) {
        return res.status(400).json({ error: 'Title and caption are required.' });
      }
      const inserted = await db
        .insert(galleryItems)
        .values({
          title,
          category,
          mediaType,
          mediaUrl,
          caption,
          eventDate: new Date().toISOString().slice(0, 10),
        })
        .returning();
      res.status(201).json({ item: inserted[0] });
    } catch (err) {
      console.error('Gallery add error:', err);
      res.status(400).json({ error: 'Unable to add gallery item.' });
    }
  }
);

app.delete(
  '/api/admin/gallery/:id',
  requireAuth,
  requireModulePermission('gallery', 'delete'),
  async (req: AuthRequest, res) => {
    try {
      await db.delete(galleryItems).where(eq(galleryItems.id, Number(req.params.id)));
      res.json({ message: 'Gallery item removed.' });
    } catch (err) {
      console.error('Gallery delete error:', err);
      res.status(500).json({ error: 'Unable to delete gallery item.' });
    }
  }
);

app.post(
  '/api/admin/study-materials',
  requireAuth,
  requireModulePermission('courses', 'add'),
  async (req: AuthRequest, res) => {
    try {
      const courseId = Number(req.body?.courseId);
      const title = sanitizeText(req.body?.title, 160);
      const materialType = sanitizeText(req.body?.materialType || 'PDF Notes', 50);
      const description = sanitizeText(req.body?.description, 400);
      const resourceUrl = sanitizeText(req.body?.resourceUrl || '#resource', 200);
      if (!Number.isInteger(courseId) || !title || !description) {
        return res.status(400).json({ error: 'Course, title, and description are required.' });
      }
      const inserted = await db
        .insert(studyMaterials)
        .values({
          courseId,
          title,
          materialType,
          description,
          resourceUrl,
          createdBy: req.authUser!.fullName,
        })
        .returning();
      res.status(201).json({ material: inserted[0] });
    } catch (err) {
      console.error('Study material error:', err);
      res.status(500).json({ error: 'Unable to add study material.' });
    }
  }
);

// ==================== START SERVER WITH VITE MIDDLEWARE ====================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Success Point Educational Institute server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
