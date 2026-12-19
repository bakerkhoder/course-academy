import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { forbidden, unauthorized } from './errors.js';

export const COOKIE = 'sid';

export const hashPassword = (pw) => bcrypt.hash(pw, 12);
export const verifyPassword = (pw, hash) => bcrypt.compare(pw, hash);

// Constant-time-ish dummy compare so unknown emails take as long as wrong passwords
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);
export const dummyVerify = (pw) => bcrypt.compare(pw, DUMMY_HASH);

export function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: user.id, v: user.token_version }, config.jwtSecret, {
    expiresIn: `${config.sessionDays}d`,
  });
  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: config.isProd,
    sameSite: 'lax',
    maxAge: config.sessionDays * 86400_000,
    path: '/',
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE, { path: '/' });
}

export const publicUser = (u) =>
  u && { id: u.id, email: u.email, name: u.name, phone: u.phone, role: u.role, createdAt: u.created_at };

/** Attaches req.user when a valid session cookie is present. Never throws. */
export function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = db().prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
      // token_version lets us revoke all sessions (logout everywhere / password change / deactivate)
      if (user && user.is_active && user.token_version === payload.v) req.user = user;
    } catch {
      /* invalid or expired token: treat as signed out */
    }
  }
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) throw unauthorized();
  next();
}

export const requireRole =
  (...roles) =>
  (req, _res, next) => {
    if (!req.user) throw unauthorized();
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };

export const isStaff = (u) => u && (u.role === 'admin' || u.role === 'employee');
