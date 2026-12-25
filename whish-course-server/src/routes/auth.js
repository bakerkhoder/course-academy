import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db/index.js';
import { parse, z, email, password } from '../lib/validate.js';
import {
  hashPassword, verifyPassword, dummyVerify, setSessionCookie, clearSessionCookie, publicUser, requireAuth,
} from '../lib/auth.js';
import { HttpError, badRequest, conflict, unauthorized } from '../lib/errors.js';

const tooMany = (msg) => new HttpError(429, msg);

const r = Router();

// Brute-force protection: 10 attempts / 15 min per IP on login & register
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, skip: () => process.env.NODE_ENV === 'test', standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });

// Per-account protection against attacks spread over many IPs: 8 wrong passwords for one email
// within 15 minutes locks that email for 15 minutes (the right password is refused too while locked).
const failures = new Map(); // email -> { count, first }
const LOCK_WINDOW = 15 * 60_000, LOCK_AFTER = 8;
function isLocked(email) {
  const f = failures.get(email);
  if (!f) return false;
  if (Date.now() - f.first > LOCK_WINDOW) { failures.delete(email); return false; }
  return f.count >= LOCK_AFTER;
}
function recordFailure(email) {
  const f = failures.get(email);
  if (!f || Date.now() - f.first > LOCK_WINDOW) failures.set(email, { count: 1, first: Date.now() });
  else f.count++;
  if (failures.size > 10_000) failures.delete(failures.keys().next().value); // bound memory
}

r.post('/register', authLimiter, async (req, res) => {
  const body = parse(
    z.object({ name: z.string().trim().min(2, 'Enter your name').max(80), email, password, phone: z.string().trim().max(30).optional() }),
    req.body,
  );
  if (db().prepare('SELECT 1 FROM users WHERE email = ?').get(body.email)) throw conflict('An account with this email already exists');
  const hash = await hashPassword(body.password);
  const info = db()
    .prepare('INSERT INTO users (email, name, phone, password_hash) VALUES (?,?,?,?)')
    .run(body.email, body.name, body.phone || null, hash);
  const user = db().prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  setSessionCookie(res, user);
  res.status(201).json({ user: publicUser(user) });
});

r.post('/login', authLimiter, async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1).max(200) }), req.body);
  const key = body.email.toLowerCase();
  if (isLocked(key)) throw tooMany('Too many wrong passwords for this account. Please wait 15 minutes and try again.');
  const user = db().prepare('SELECT * FROM users WHERE email = ?').get(body.email);
  const ok = user ? await verifyPassword(body.password, user.password_hash) : await dummyVerify(body.password);
  if (!ok) { recordFailure(key); throw unauthorized('Wrong email or password'); }
  failures.delete(key);
  if (!user.is_active) throw unauthorized('This account is disabled. Contact support.');
  db().prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
  setSessionCookie(res, user);
  res.json({ user: publicUser(user) });
});

r.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

r.get('/me', (req, res) => res.json({ user: publicUser(req.user) || null }));

r.patch('/me', requireAuth, async (req, res) => {
  const body = parse(
    z.object({
      name: z.string().trim().min(2).max(80).optional(),
      phone: z.string().trim().max(30).optional(),
      currentPassword: z.string().optional(),
      newPassword: password.optional(),
    }),
    req.body,
  );
  const u = req.user;
  if (body.newPassword) {
    if (!body.currentPassword || !(await verifyPassword(body.currentPassword, u.password_hash)))
      throw badRequest('Current password is incorrect', { currentPassword: 'Current password is incorrect' });
    // bumping token_version signs out every other device
    db().prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(await hashPassword(body.newPassword), u.id);
  }
  db().prepare('UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE id = ?').run(body.name ?? null, body.phone ?? null, u.id);
  const fresh = db().prepare('SELECT * FROM users WHERE id = ?').get(u.id);
  setSessionCookie(res, fresh);
  res.json({ user: publicUser(fresh) });
});

export default r;
