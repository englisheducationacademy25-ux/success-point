import type { Request, Response, NextFunction } from 'express';
import { and, eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { parseCookies, verifyReauthToken, verifySessionToken } from '../lib/security.ts';
import { db } from '../db/index.ts';
import { siteSettings, userSessions, users } from '../db/schema.ts';

export type PermissionAction =
  | 'view'
  | 'add'
  | 'edit'
  | 'approve'
  | 'reject'
  | 'download'
  | 'print'
  | 'export'
  | 'delete'
  | 'manage_users';

export type PermissionMatrix = Record<string, string[]>;

export interface AuthenticatedUser {
  id: number;
  uid: string;
  userCode: string;
  username: string;
  email: string;
  fullName: string;
  phone: string;
  role: string;
  department: string;
  designation: string;
  assignedResponsibilities: string;
  districtId: number | null;
  franchiseId: number | null;
  status: string;
  mustChangePassword: boolean;
  twoFactorEnabled: boolean;
  customPermissions: string[];
  permissionMatrix: PermissionMatrix;
  isSample: boolean;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  sessionId?: string;
}

const OWNER_ADMIN_EMAIL = 'englisheducationacademy25@gmail.com';

export const ALL_PERMISSION_MODULES = [
  'students',
  'admissions',
  'franchises',
  'courses',
  'exams',
  'admit_cards',
  'marksheets',
  'certificates',
  'migrations',
  'fees',
  'payments',
  'refunds',
  'staff',
  'attendance',
  'id_cards',
  'notices',
  'gallery',
  'cms',
  'branding',
  'templates',
  'districts',
  'enquiries',
  'tickets',
  'users',
  'reports',
  'backups',
  'security',
] as const;

export const ALL_PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'add',
  'edit',
  'approve',
  'reject',
  'download',
  'print',
  'export',
  'delete',
  'manage_users',
];

const ALL_ACTIONS_LIST = [...ALL_PERMISSION_ACTIONS];

// Granular Default Module x Action Permission Matrix per Role
export const DEFAULT_ROLE_PERMISSION_MATRIX: Record<string, PermissionMatrix> = {
  super_admin: Object.fromEntries(ALL_PERMISSION_MODULES.map((m) => [m, ALL_ACTIONS_LIST])),
  admin: {
    students: ['view', 'add', 'edit', 'approve', 'download', 'print', 'export'],
    admissions: ['view', 'add', 'edit', 'approve', 'reject', 'export'],
    franchises: ['view', 'add', 'edit', 'approve', 'reject', 'export'],
    courses: ['view', 'add', 'edit', 'delete'],
    exams: ['view', 'add', 'edit', 'approve'],
    admit_cards: ['view', 'approve', 'download', 'print'],
    marksheets: ['view', 'add', 'edit', 'approve', 'download', 'print'],
    certificates: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print'],
    migrations: ['view', 'edit', 'approve', 'reject', 'download', 'print'],
    fees: ['view', 'add', 'edit', 'export'],
    payments: ['view', 'add', 'edit', 'export'],
    refunds: ['view', 'approve', 'reject'],
    staff: ['view', 'add', 'edit', 'approve'],
    attendance: ['view', 'add', 'edit'],
    id_cards: ['view', 'print', 'download'],
    notices: ['view', 'add', 'edit', 'delete'],
    gallery: ['view', 'add', 'delete'],
    cms: ['view', 'edit'],
    branding: ['view', 'edit'],
    templates: ['view', 'edit'],
    districts: ['view', 'add', 'edit'],
    enquiries: ['view', 'edit'],
    tickets: ['view', 'edit'],
    users: ['view', 'add', 'edit', 'manage_users'],
    reports: ['view', 'export'],
    backups: ['view', 'add'],
    security: ['view', 'edit'],
  },
  exam_controller: {
    students: ['view', 'download'],
    exams: ['view', 'add', 'edit', 'approve'],
    admit_cards: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print'],
    marksheets: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print', 'export'],
    certificates: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print'],
    migrations: ['view', 'edit', 'approve', 'reject', 'download', 'print'],
    templates: ['view', 'edit'],
    notices: ['view', 'add'],
    reports: ['view', 'export'],
  },
  office_manager: {
    students: ['view', 'add', 'edit', 'download', 'print'],
    admissions: ['view', 'add', 'edit'],
    staff: ['view', 'edit', 'approve'],
    attendance: ['view', 'add', 'edit'],
    id_cards: ['view', 'download', 'print'],
    enquiries: ['view', 'edit'],
    tickets: ['view', 'edit'],
    notices: ['view', 'add', 'edit', 'delete'],
    gallery: ['view', 'add', 'delete'],
    reports: ['view', 'export'],
  },
  admission_officer: {
    students: ['view', 'add', 'download'],
    admissions: ['view', 'add', 'edit', 'approve', 'reject'],
    id_cards: ['view', 'download', 'print'],
    enquiries: ['view', 'add', 'edit'],
    notices: ['view'],
    reports: ['view', 'export'],
  },
  accountant: {
    students: ['view'],
    fees: ['view', 'add', 'edit', 'export'],
    payments: ['view', 'add', 'edit', 'approve', 'download', 'print', 'export'],
    refunds: ['view', 'add', 'edit', 'approve', 'reject'],
    franchises: ['view', 'edit'],
    migrations: ['view', 'edit'],
    reports: ['view', 'export'],
  },
  district_coordinator: {
    students: ['view', 'add', 'edit', 'download', 'print'],
    admissions: ['view', 'add', 'edit', 'approve', 'reject'],
    franchises: ['view', 'approve', 'reject'],
    fees: ['view'],
    payments: ['view'],
    id_cards: ['view', 'download', 'print'],
    enquiries: ['view', 'edit'],
    tickets: ['view', 'edit'],
    notices: ['view', 'add'],
    staff: ['view'],
    reports: ['view', 'export'],
  },
  franchise: {
    students: ['view', 'add', 'download', 'print'],
    admissions: ['view', 'add'],
    attendance: ['view', 'add'],
    fees: ['view', 'add'],
    payments: ['view', 'add', 'download', 'print'],
    id_cards: ['view', 'download', 'print'],
    admit_cards: ['view', 'download'],
    marksheets: ['view', 'download'],
    certificates: ['view', 'add'],
    notices: ['view'],
    tickets: ['view', 'add'],
    reports: ['view', 'export'],
  },
  staff: {
    students: ['view'],
    admissions: ['view', 'edit'],
    attendance: ['view', 'add', 'edit'],
    notices: ['view', 'add'],
    tickets: ['view', 'edit'],
    staff: ['view', 'add'],
  },
  student: {
    students: ['view'],
    fees: ['view', 'add'],
    payments: ['view', 'download'],
    admit_cards: ['view', 'download'],
    marksheets: ['view', 'download'],
    certificates: ['view', 'download'],
    migrations: ['view', 'add', 'download'],
    id_cards: ['view', 'download'],
    tickets: ['view', 'add'],
    notices: ['view'],
  },
};

// Backward-compatible legacy flat capability list
export const ROLE_CAPABILITIES: Record<string, string[]> = {
  super_admin: ['*'],
  admin: [
    'cms', 'courses', 'admissions', 'students', 'franchises', 'exams', 'marksheets',
    'admit_cards', 'certificates', 'migrations', 'templates', 'branding', 'whatsapp',
    'backups', 'audit_view', 'staff', 'fees', 'payments', 'refunds', 'notices', 'gallery', 'districts', 'users', 'id_cards', 'reports', 'enquiries', 'tickets',
  ],
  exam_controller: ['exams', 'marksheets', 'admit_cards', 'certificates', 'migrations', 'templates', 'students', 'notices', 'reports'],
  office_manager: ['admissions', 'students', 'staff', 'notices', 'gallery', 'tickets', 'enquiries', 'attendance', 'id_cards', 'reports'],
  admission_officer: ['admissions', 'students', 'id_cards', 'enquiries', 'notices', 'reports'],
  accountant: ['fees', 'payments', 'refunds', 'franchises', 'migrations', 'reports'],
  district_coordinator: ['admissions', 'students', 'franchises', 'fees', 'notices', 'tickets', 'enquiries', 'id_cards', 'reports'],
  franchise: ['franchise_portal'],
  staff: ['staff_portal'],
  student: ['student_portal'],
};

function normalizeRole(role: string): string {
  return role === 'state_admin' ? 'admin' : role;
}

export function userHasPermission(user: AuthenticatedUser, permission: string): boolean {
  const role = normalizeRole(user.role);
  if (role === 'super_admin') return true;
  const baseCaps = ROLE_CAPABILITIES[role] ?? [];
  if (baseCaps.includes('*') || baseCaps.includes(permission)) return true;
  if (Array.isArray(user.customPermissions) && user.customPermissions.includes(permission)) return true;
  const matrixActions = user.permissionMatrix?.[permission];
  return Array.isArray(matrixActions) && matrixActions.length > 0;
}

export function userHasModuleAction(
  user: AuthenticatedUser,
  moduleName: string,
  action: PermissionAction = 'view'
): boolean {
  const role = normalizeRole(user.role);
  if (role === 'super_admin') return true;
  const customModule = user.permissionMatrix?.[moduleName];
  if (Array.isArray(customModule)) {
    return customModule.includes(action) || customModule.includes('*');
  }
  const roleDefault = DEFAULT_ROLE_PERMISSION_MATRIX[role]?.[moduleName];
  if (Array.isArray(roleDefault) && roleDefault.includes(action)) return true;
  if (Array.isArray(user.customPermissions) && user.customPermissions.includes(moduleName)) {
    return action === 'view' || action === 'edit' || action === 'add';
  }
  return false;
}

let cachedTimeoutMinutes = 10;
let lastTimeoutFetch = 0;

export async function getConfiguredInactivityMinutes(): Promise<number> {
  if (Date.now() - lastTimeoutFetch < 30_000) return cachedTimeoutMinutes;
  try {
    const row = await db.select().from(siteSettings).where(eq(siteSettings.key, 'security_policy')).limit(1);
    const val = Number((row[0]?.value as Record<string, unknown> | undefined)?.inactivityTimeoutMinutes ?? 10);
    if (Number.isFinite(val) && val >= 2 && val <= 240) {
      cachedTimeoutMinutes = val;
    }
    lastTimeoutFetch = Date.now();
  } catch {
    // Fallback to default 10 min
  }
  return cachedTimeoutMinutes;
}

export function invalidateSecurityPolicyCache() {
  lastTimeoutFetch = 0;
}

async function syncFirebaseUser(uid: string, email: string, name?: string) {
  const normalizedEmail = email.toLowerCase();
  const isOwner = normalizedEmail === OWNER_ADMIN_EMAIL;
  const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing.length > 0) {
    const u = existing[0];
    if (isOwner && u.role !== 'super_admin') {
      const updated = await db
        .update(users)
        .set({ role: 'super_admin', status: 'active', userCode: u.userCode || 'SPI/SA/0001' })
        .where(eq(users.id, u.id))
        .returning();
      return updated[0];
    }
    return u;
  }

  const byEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (byEmail.length > 0) {
    const updated = await db
      .update(users)
      .set({
        uid,
        role: isOwner ? 'super_admin' : byEmail[0].role,
        userCode: isOwner ? byEmail[0].userCode || 'SPI/SA/0001' : byEmail[0].userCode,
      })
      .where(eq(users.id, byEmail[0].id))
      .returning();
    return updated[0];
  }

  const inserted = await db
    .insert(users)
    .values({
      uid,
      userCode: isOwner ? 'SPI/SA/0001' : `SPI/STU/${new Date().getFullYear()}/G${Math.floor(1000 + Math.random() * 8999)}`,
      username: normalizedEmail.split('@')[0].replace(/[^a-z0-9_]/gi, '').toLowerCase(),
      email: normalizedEmail,
      fullName: name || normalizedEmail.split('@')[0],
      role: isOwner ? 'super_admin' : 'student',
      department: isOwner ? 'Head Office Governance' : 'Student Portal',
      designation: isOwner ? 'Super Administrator' : 'Registered Learner',
      status: 'active',
      isSample: false,
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email: normalizedEmail },
    })
    .returning();
  return inserted[0];
}

function toAuthUser(u: typeof users.$inferSelect): AuthenticatedUser {
  return {
    id: u.id,
    uid: u.uid,
    userCode: u.userCode || '',
    username: u.username || '',
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    role: u.role,
    department: u.department || 'General',
    designation: u.designation || '',
    assignedResponsibilities: u.assignedResponsibilities || '',
    districtId: u.districtId,
    franchiseId: u.franchiseId,
    status: u.status,
    mustChangePassword: Boolean(u.mustChangePassword),
    twoFactorEnabled: u.twoFactorEnabled,
    customPermissions: Array.isArray(u.customPermissions) ? u.customPermissions : [],
    permissionMatrix:
      u.permissionMatrix && typeof u.permissionMatrix === 'object' ? u.permissionMatrix : {},
    isSample: u.isSample,
  };
}

const PASSWORD_CHANGE_ALLOWED_PATHS = new Set([
  '/api/auth/me',
  '/api/auth/heartbeat',
  '/api/auth/extend-session',
  '/api/auth/logout',
  '/api/auth/logout-all',
  '/api/auth/change-password',
  '/api/auth/reauthenticate',
]);

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const cookies = parseCookies(req.headers.cookie);
  let token = '';
  let fromCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (cookies.sp_session) {
    token = cookies.sp_session.trim();
    fromCookie = true;
  }

  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }

  // CSRF check when authenticating purely via cookie on mutating routes
  if (fromCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const headerCsrf = String(req.headers['x-csrf-token'] || '');
    if (!cookies.sp_csrf || !headerCsrf || cookies.sp_csrf !== headerCsrf) {
      return res.status(403).json({ error: 'CSRF security validation failed.' });
    }
  }

  try {
    if (token.startsWith('sp1.')) {
      const payload = verifySessionToken(token);
      if (!payload || !payload.sid) {
        return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.', sessionExpired: true });
      }

      const sessionRows = await db
        .select()
        .from(userSessions)
        .where(and(eq(userSessions.sessionId, payload.sid), eq(userSessions.isActive, true)))
        .limit(1);

      if (sessionRows.length === 0) {
        return res.status(401).json({ error: 'Session has been logged out or revoked.', sessionExpired: true });
      }

      const sess = sessionRows[0];
      const now = new Date();
      if (sess.expiresAt < now) {
        await db
          .update(userSessions)
          .set({ isActive: false, revokedAt: now, revokedReason: 'max_lifetime_expired' })
          .where(eq(userSessions.id, sess.id));
        return res.status(401).json({ error: 'Session lifetime expired. Please re-authenticate.', sessionExpired: true });
      }

      const timeoutMins = await getConfiguredInactivityMinutes();
      const idleMs = now.getTime() - new Date(sess.lastActivityAt).getTime();
      if (idleMs > timeoutMins * 60_000) {
        await db
          .update(userSessions)
          .set({ isActive: false, revokedAt: now, revokedReason: 'inactivity_timeout' })
          .where(eq(userSessions.id, sess.id));
        return res.status(401).json({
          error: `Session expired after ${timeoutMins} minutes of inactivity.`,
          sessionExpired: true,
        });
      }

      const found = await db.select().from(users).where(eq(users.uid, payload.uid)).limit(1);
      if (found.length === 0 || found[0].status === 'suspended' || found[0].status === 'inactive') {
        return res.status(403).json({ error: 'Account unavailable, inactive, or suspended.' });
      }

      if (found[0].mustChangePassword && !PASSWORD_CHANGE_ALLOWED_PATHS.has(req.path)) {
        return res.status(403).json({
          error: 'First-login password change is required before accessing portal resources.',
          mustChangePassword: true,
        });
      }

      // Slide inactivity window unless this is a passive status poll
      if (req.query?.passive !== '1') {
        await db
          .update(userSessions)
          .set({ lastActivityAt: now })
          .where(eq(userSessions.id, sess.id));
      }

      req.authUser = toAuthUser(found[0]);
      req.sessionId = sess.sessionId;
      return next();
    }

    // Verify Firebase ID Token (Google Sign-In)
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return res.status(401).json({ error: 'Verified email is required.' });
    }
    const dbUser = await syncFirebaseUser(decoded.uid, decoded.email, decoded.name);
    if (dbUser.status === 'suspended' || dbUser.status === 'inactive') {
      return res.status(403).json({ error: 'Account is inactive or suspended.' });
    }
    req.authUser = toAuthUser(dbUser);
    req.sessionId = `firebase_${decoded.uid.slice(0, 12)}`;
    return next();
  } catch (error) {
    console.error('Auth verification error:', error);
    return res.status(401).json({ error: 'Invalid authentication credentials.' });
  }
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const cookies = parseCookies(req.headers.cookie);
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (cookies.sp_session) {
    token = cookies.sp_session.trim();
  }
  if (!token) return next();

  try {
    if (token.startsWith('sp1.')) {
      const payload = verifySessionToken(token);
      if (payload?.sid) {
        const sess = await db
          .select()
          .from(userSessions)
          .where(and(eq(userSessions.sessionId, payload.sid), eq(userSessions.isActive, true)))
          .limit(1);
        if (sess.length > 0 && sess[0].expiresAt > new Date()) {
          const found = await db.select().from(users).where(eq(users.uid, payload.uid)).limit(1);
          if (found.length > 0 && found[0].status === 'active') {
            req.authUser = toAuthUser(found[0]);
            req.sessionId = sess[0].sessionId;
          }
        }
      }
    } else {
      const decoded = await adminAuth.verifyIdToken(token);
      if (decoded.email) {
        const dbUser = await syncFirebaseUser(decoded.uid, decoded.email, decoded.name);
        if (dbUser.status === 'active') {
          req.authUser = toAuthUser(dbUser);
          req.sessionId = `firebase_${decoded.uid.slice(0, 12)}`;
        }
      }
    }
  } catch {
    // Ignore invalid optional token
  }
  next();
}

export function requireRole(allowedRoles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const effectiveRole = normalizeRole(req.authUser.role);
    const effectiveAllowed = allowedRoles.includes('state_admin') && !allowedRoles.includes('admin')
      ? [...allowedRoles, 'admin']
      : allowedRoles;
    if (!effectiveAllowed.includes(effectiveRole) && !effectiveAllowed.includes(req.authUser.role)) {
      return res.status(403).json({ error: 'Insufficient role permissions for this action.' });
    }
    next();
  };
}

export function requirePermission(permission: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!userHasPermission(req.authUser, permission)) {
      return res.status(403).json({ error: `Permission "${permission}" is required for this action.` });
    }
    next();
  };
}

export function requireModulePermission(moduleName: string, action: PermissionAction = 'view') {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!userHasModuleAction(req.authUser, moduleName, action)) {
      return res.status(403).json({
        error: `Access denied: "${action}" permission on "${moduleName}" is required.`,
      });
    }
    next();
  };
}

export function hasValidReauthHeader(req: AuthRequest): boolean {
  if (!req.authUser) return false;
  const headerToken = String(req.headers['x-reauth-token'] || '');
  return verifyReauthToken(headerToken, req.authUser.uid);
}
