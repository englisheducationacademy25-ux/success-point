import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { db } from '../db/index.ts';
import { userSessions } from '../db/schema.ts';
import { setAuthCookies, signSessionToken } from './security.ts';

export async function createServerSession(
  req: Request,
  res: Response,
  user: { id: number; uid: string; email: string; role: string },
  persistent = true
) {
  const sid = `sess_${crypto.randomUUID()}`;
  const csrfToken = crypto.randomBytes(16).toString('hex');
  await db.insert(userSessions).values({
    sessionId: sid,
    userId: user.id,
    role: user.role,
    ipAddress: req.ip || req.socket.remoteAddress || '',
    userAgent: String(req.headers['user-agent'] || '').slice(0, 200),
    isActive: true,
    lastActivityAt: new Date(),
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 12),
  });
  const token = signSessionToken({ sid, uid: user.uid, email: user.email, role: user.role });
  setAuthCookies(res, req, token, csrfToken, persistent);
  return { token, sid };
}
