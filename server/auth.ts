import crypto from 'crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { executeSql, queryOne } from './db.ts';
import type { SafeUser, UserRecord, UserRole } from './types.ts';

export const SESSION_COOKIE_NAME = 'fm_session';
const SESSION_TTL_DAYS = 7;

export interface AuthenticatedRequest extends Request {
  user?: SafeUser;
  authSource?: 'bearer' | 'cookie';
}

export function toSafeUser(row: UserRecord): SafeUser {
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    phone: row.phone,
    district: row.district,
    village: row.village,
    active: Boolean(row.active),
    created_at: row.created_at,
  };
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      try {
        const val = decodeURIComponent(part.slice(idx + 1).trim());
        result[key] = val;
      } catch {
        // Ignore malformed cookie segment
      }
    }
  }
  return result;
}

export async function createSession(userId: number): Promise<string> {
  // Prune expired sessions opportunistically
  await executeSql("DELETE FROM sessions WHERE expires_at <= datetime('now')").catch(() => {});
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
  await executeSql('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)', [
    token,
    userId,
    expiresAt,
  ]);
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await executeSql('DELETE FROM sessions WHERE token = ?', [token]);
}

export function setSessionCookie(res: Response, token: string): void {
  const maxAge = SESSION_TTL_DAYS * 24 * 60 * 60;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function extractToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[SESSION_COOKIE_NAME]) {
    return { token: cookies[SESSION_COOKIE_NAME], source: 'cookie' };
  }
  return { token: null, source: null };
}

export async function attachUser(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { token, source } = extractToken(req);
    if (!token) {
      return next();
    }

    // Always read user & role directly from DB on every request
    const row = await queryOne<UserRecord>(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > datetime('now') AND u.active = 1`,
      [token]
    );

    if (row) {
      req.user = toSafeUser(row);
      req.authSource = source || undefined;
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  // CSRF protection when relying purely on cookie auth for state-changing requests
  if (req.authSource === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const xrw = req.headers['x-requested-with'];
    const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
    const originHost = origin ? (() => { try { return new URL(origin).host; } catch { return ''; } })() : '';
    if (!xrw && originHost !== host) {
      res.status(403).json({ error: 'Invalid request origin' });
      return;
    }
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Access denied. You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

export async function isAdminNeedsSetup(): Promise<boolean> {
  if (process.env.ADMIN_PASSWORD?.trim()) {
    return false;
  }
  const admin = await queryOne<{ password_hash: string; admin_claimed?: number }>(
    "SELECT password_hash, admin_claimed FROM users WHERE email = 'admin@farmermarket.com' AND role = 'ADMIN'"
  );
  if (!admin) return true;
  return !admin.password_hash || Number(admin.admin_claimed ?? 0) === 0;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
}): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    // Periodically clean up expired buckets
    if (hits.size > 500) {
      for (const [k, v] of hits.entries()) {
        if (v.resetAt <= now) hits.delete(k);
      }
    }

    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const current = hits.get(ip);

    if (!current || current.resetAt <= now) {
      hits.set(ip, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (current.count >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({ error: options.message });
      return;
    }

    current.count += 1;
    next();
  };
}
