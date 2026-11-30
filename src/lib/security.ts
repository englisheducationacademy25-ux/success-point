import crypto from 'node:crypto';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

function getBackupEncryptionKey(): Buffer {
  const source = process.env.BACKUP_ENCRYPTION_KEY || getSigningSecret();
  return crypto.createHash('sha256').update(source).digest();
}

// Primary Password Hashing: Argon2id (with backward-compatible bcrypt & legacy scrypt verification)
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !password) return false;
  if (storedHash.startsWith('$argon2')) {
    try {
      return await argon2.verify(storedHash, password);
    } catch {
      return false;
    }
  }
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    return bcrypt.compare(password, storedHash);
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password@123',
  'password@1234',
  'password1234',
  'admin@123456',
  'admin1234567',
  'success@1234',
  'successpoint1',
  'welcome@1234',
  'qwerty@12345',
  '123456789012',
  'changeme@123',
  'letmein@1234',
  'india@123456',
  'dhubri@12345',
]);

export function validatePasswordPolicy(pw: string): { valid: boolean; score: number; errors: string[] } {
  const errors: string[] = [];
  if (typeof pw !== 'string') {
    return { valid: false, score: 0, errors: ['Password is required.'] };
  }
  if (pw.length < 12) errors.push('Minimum 12 characters required.');
  if (!/[A-Z]/.test(pw)) errors.push('Include at least one uppercase letter (A-Z).');
  if (!/[a-z]/.test(pw)) errors.push('Include at least one lowercase letter (a-z).');
  if (!/\d/.test(pw)) errors.push('Include at least one numeric digit (0-9).');
  if (!/[^A-Za-z0-9\s]/.test(pw)) errors.push('Include at least one special character (!@#$%^&*).');

  const lower = pw.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower) || /^(.)\1+$/.test(pw)) {
    errors.push('Common or predictable passwords are not permitted.');
  }

  let score = 0;
  if (pw.length >= 12) score += 25;
  if (pw.length >= 16) score += 10;
  if (/[A-Z]/.test(pw)) score += 15;
  if (/[a-z]/.test(pw)) score += 15;
  if (/\d/.test(pw)) score += 15;
  if (/[^A-Za-z0-9\s]/.test(pw)) score += 20;
  if (errors.length > 0 && score > 70) score = 60;

  return { valid: errors.length === 0, score: Math.min(100, score), errors };
}

export function isStrongPassword(pw: string): boolean {
  return validatePasswordPolicy(pw).valid;
}

export async function isPasswordInHistory(newPassword: string, historyHashes: string[]): Promise<boolean> {
  if (!Array.isArray(historyHashes) || historyHashes.length === 0) return false;
  for (const oldHash of historyHashes.slice(-5)) {
    if (oldHash && (await verifyPassword(newPassword, oldHash))) {
      return true;
    }
  }
  return false;
}

export function generateStrongTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '@#$%&*!?';
  const all = upper + lower + digits + special;
  const pick = (pool: string) => pool[crypto.randomInt(0, pool.length)];
  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(special),
    pick(special),
  ];
  for (let i = 0; i < 6; i++) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function generateRecoveryCodes(count = 6): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const partA = crypto.randomBytes(2).toString('hex').toUpperCase();
    const partB = crypto.randomBytes(2).toString('hex').toUpperCase();
    codes.push(`SPI-${partA}-${partB}`);
  }
  return codes;
}

export interface SessionPayload {
  sid: string;
  uid: string;
  email: string;
  role: string;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'exp'>, ttlMs = 1000 * 60 * 60 * 12): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `sp1.${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token.startsWith('sp1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signReauthToken(uid: string, ttlMs = 1000 * 60 * 10): string {
  const payload = { uid, exp: Date.now() + ttlMs, kind: 'reauth' };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(`reauth:${encoded}`).digest('base64url');
  return `ra1.${encoded}.${sig}`;
}

export function verifyReauthToken(token: string, expectedUid: string): boolean {
  if (!token || !token.startsWith('ra1.')) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [, encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSigningSecret()).update(`reauth:${encoded}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      uid: string;
      exp: number;
      kind: string;
    };
    return parsed.kind === 'reauth' && parsed.uid === expectedUid && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function setAuthCookies(res: Response, req: Request, token: string, csrfToken: string, persistent = true) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  const sameSite = isHttps ? 'None' : 'Lax';
  const secureFlag = isHttps ? '; Secure' : '';
  const maxAge = persistent ? '; Max-Age=43200' : ''; // Omit Max-Age on browser-session mode so browser exit discards cookie
  res.append('Set-Cookie', `sp_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=${sameSite}${secureFlag}${maxAge}`);
  res.append('Set-Cookie', `sp_csrf=${encodeURIComponent(csrfToken)}; Path=/; SameSite=${sameSite}${secureFlag}${maxAge}`);
}

export function clearAuthCookies(res: Response, req: Request) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https' || process.env.NODE_ENV === 'production';
  const sameSite = isHttps ? 'None' : 'Lax';
  const secureFlag = isHttps ? '; Secure' : '';
  res.append('Set-Cookie', `sp_session=; Path=/; HttpOnly; SameSite=${sameSite}${secureFlag}; Max-Age=0`);
  res.append('Set-Cookie', `sp_csrf=; Path=/; SameSite=${sameSite}${secureFlag}; Max-Age=0`);
}

// AES-256-GCM Encrypted Backup Helpers
export function encryptBackupPayload(data: unknown): { encryptedPayload: string; checksumSha256: string } {
  const json = JSON.stringify(data);
  const checksumSha256 = crypto.createHash('sha256').update(json).digest('hex');
  const iv = crypto.randomBytes(12);
  const key = getBackupEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const packed = `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`;
  return { encryptedPayload: packed, checksumSha256 };
}

export function decryptBackupPayload(packed: string, expectedChecksum?: string): Record<string, unknown> {
  const [ivB64, tagB64, dataB64] = packed.split('.');
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error('Malformed encrypted backup payload.');
  }
  const key = getBackupEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64')),
    decipher.final(),
  ]).toString('utf8');
  if (expectedChecksum) {
    const actualChecksum = crypto.createHash('sha256').update(decrypted).digest('hex');
    if (actualChecksum !== expectedChecksum) {
      throw new Error('Backup integrity check failed (SHA-256 mismatch).');
    }
  }
  return JSON.parse(decrypted) as Record<string, unknown>;
}

// Validation helpers
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

export function isValidIndianMobile(mobile: string): boolean {
  const digits = mobile.replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(digits);
}

export function isValidPinCode(pin: string): boolean {
  return /^\d{6}$/.test(pin.trim());
}

export function sanitizeText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return '';
  return input.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

const ALLOWED_DATA_URI_PREFIXES = [
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/png;base64,',
  'data:image/webp;base64,',
  'data:image/svg+xml;base64,',
  'data:application/pdf;base64,',
];

export function validateUploadedDataUri(dataUri: unknown, maxBytes = 2_000_000): string {
  if (typeof dataUri !== 'string' || !dataUri) return '';
  const lower = dataUri.slice(0, 48).toLowerCase();
  const isAllowed = ALLOWED_DATA_URI_PREFIXES.some((p) => lower.startsWith(p));
  if (!isAllowed) {
    throw new Error('Unsupported file format. Allowed: JPG, PNG, WEBP, SVG, or PDF.');
  }
  if (dataUri.length > maxBytes * 1.38) {
    throw new Error('Uploaded file exceeds the 2 MB security limit.');
  }
  if (lower.startsWith('data:image/svg+xml;base64,')) {
    const rawSvg = Buffer.from(dataUri.slice('data:image/svg+xml;base64,'.length), 'base64').toString('utf8');
    if (/<script|on\w+\s*=|javascript:/i.test(rawSvg)) {
      throw new Error('SVG contains disallowed scripting attributes.');
    }
  }
  return dataUri;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

// In-memory sliding window rate limiter
const rateStore = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(keyPrefix: string, maxRequests = 30, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const record = rateStore.get(key);
    if (!record || record.resetAt < now) {
      rateStore.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (record.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please try again in a minute.' });
    }
    record.count += 1;
    next();
  };
}
