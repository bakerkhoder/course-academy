import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { db } from '../db/index.js';
import { forbidden, unauthorized } from './errors.js';

export const COOKIE = 'sid';

export const hashPassword = (pw) => bcrypt.hash(pw, 12);
// Accounts created at checkout without a password store '' and can never match a password
export const verifyPassword = (pw, hash) => (hash ? bcrypt.compare(pw, hash) : dummyVerify(pw).then(() => false));

// Constant-time-ish dummy compare so unknown emails take as long as wrong passwords
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);
export const dummyVerify = (pw) => bcrypt.compare(pw, DUMMY_HASH);

export const isStaff = (u) => u && (u.role === 'admin' || u.role === 'employee');

/** "Chrome on Windows", "Safari on iPhone"… shown in the device list (never trusted for security). */
export function deviceLabel(ua = '') {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : '';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /OPR\//.test(ua) ? 'Opera'
    : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [br, os].filter(Boolean).join(' · ') || 'Unknown device';
}

function writeCookie(res, user, sid) {
  const token = jwt.sign({ sub: user.id, v: user.token_version, sid }, config.jwtSecret, { expiresIn: `${config.sessionDays}d` });
  res.cookie(COOKIE, token, { httpOnly: true, secure: config.isProd, sameSite: 'lax', maxAge: config.sessionDays * 86400_000, path: '/' });
}

/**
 * Signs the user in on this device. Customers keep at most config.maxDevices devices:
 * the least recently used ones are signed out. Returns the session id.
 */
export function startSession(req, res, user) {
  const sid = crypto.randomBytes(24).toString('base64url');
  db().transaction(() => {
    db().prepare("DELETE FROM sessions WHERE last_seen_at < datetime('now', ?)").run(`-${config.sessionDays} days`);
    db().prepare('INSERT INTO sessions (id, user_id, device, ip) VALUES (?,?,?,?)').run(sid, user.id, deviceLabel(req.get('user-agent')), req.ip || null);
    if (!isStaff(user)) {
      db()
        .prepare(
          `DELETE FROM sessions WHERE user_id = ? AND id NOT IN (
             SELECT id FROM sessions WHERE user_id = ? ORDER BY id = ? DESC, last_seen_at DESC, rowid DESC LIMIT ?)`,
        )
        .run(user.id, user.id, sid, config.maxDevices);
    }
  })();
  db().prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
  writeCookie(res, user, sid);
  return sid;
}

/** Re-issues the cookie for the current device (e.g. after token_version changed). */
export const refreshSessionCookie = (req, res, user) => writeCookie(res, user, req.sessionId);

export function endSession(req, res) {
  if (req.sessionId) db().prepare('DELETE FROM sessions WHERE id = ?').run(req.sessionId);
  res.clearCookie(COOKIE, { path: '/' });
}

export const publicUser = (u) =>
  u && {
    id: u.id, email: u.email, name: u.name, phone: u.phone, role: u.role, createdAt: u.created_at,
    hasPassword: Boolean(u.password_hash), marketingOptIn: Boolean(u.marketing_opt_in),
  };

/** Attaches req.user when a valid session cookie for a still-active device is present. Never throws. */
export function loadUser(req, _res, next) {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const session = payload.sid && db().prepare('SELECT id, user_id, last_seen_at FROM sessions WHERE id = ?').get(payload.sid);
      const user = session && session.user_id === payload.sub && db().prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
      // token_version revokes every device at once (deactivate, role change, admin password reset)
      if (user && user.is_active && user.token_version === payload.v) {
        req.user = user;
        req.sessionId = session.id;
        // Record activity at most every 5 minutes (keeps the "least recently used" order meaningful)
        if (Date.now() - Date.parse(`${session.last_seen_at.replace(' ', 'T')}Z`) > 5 * 60_000)
          db().prepare("UPDATE sessions SET last_seen_at = datetime('now') WHERE id = ?").run(session.id);
      }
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
