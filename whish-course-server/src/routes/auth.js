import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db/index.js';
import { parse, z, email, password } from '../lib/validate.js';
import {
  hashPassword, verifyPassword, dummyVerify, startSession, endSession, refreshSessionCookie, publicUser, requireAuth,
} from '../lib/auth.js';
import { HttpError, badRequest, conflict, notFound, unauthorized } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { config } from '../config.js';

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

const name = z.string().trim().min(2, 'Enter your name').max(80);
const phone = z.string().trim().max(30).optional();
const marketingOptIn = z.boolean().optional().default(false);

r.post('/register', authLimiter, async (req, res) => {
  const body = parse(z.object({ name, email, password, phone, marketingOptIn }), req.body);
  if (db().prepare('SELECT 1 FROM users WHERE email = ?').get(body.email)) throw conflict('An account with this email already exists');
  const hash = await hashPassword(body.password);
  const info = db()
    .prepare(
      `INSERT INTO users (email, name, phone, password_hash, marketing_opt_in, marketing_opt_in_at)
       VALUES (?,?,?,?,?, CASE WHEN ? THEN datetime('now') END)`,
    )
    .run(body.email, body.name, body.phone || null, hash, body.marketingOptIn ? 1 : 0, body.marketingOptIn ? 1 : 0);
  const user = db().prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  startSession(req, res, user);
  res.status(201).json({ user: publicUser(user) });
});

/**
 * Checkout without creating a password: name + email (+ optional phone and consent) is enough to buy.
 * The person is signed in on this device right away and can add a password later (Account page)
 * to watch on other devices. An email that already belongs to an account must sign in instead:
 * otherwise anyone could type someone else's email and get into their courses.
 */
r.post('/guest', authLimiter, (req, res) => {
  const body = parse(z.object({ name, email, phone, marketingOptIn }), req.body);
  const existing = db().prepare('SELECT password_hash FROM users WHERE email = ?').get(body.email);
  if (existing?.password_hash) throw conflict('This email already has an account. Please sign in with your password.');
  if (existing) throw conflict('This email was already used to buy a course. Continue on the device you used then, or ask us to send you a password.');
  const info = db()
    .prepare(
      `INSERT INTO users (email, name, phone, password_hash, signup_method, marketing_opt_in, marketing_opt_in_at)
       VALUES (?,?,?,'','guest',?, CASE WHEN ? THEN datetime('now') END)`,
    )
    .run(body.email, body.name, body.phone || null, body.marketingOptIn ? 1 : 0, body.marketingOptIn ? 1 : 0);
  const user = db().prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
  startSession(req, res, user);
  res.status(201).json({ user: publicUser(user) });
});

r.post('/login', authLimiter, async (req, res) => {
  const body = parse(z.object({ email, password: z.string().min(1).max(200) }), req.body);
  const key = body.email.toLowerCase();
  if (isLocked(key)) throw tooMany('Too many wrong passwords for this account. Please wait 15 minutes and try again.');
  const user = db().prepare('SELECT * FROM users WHERE email = ?').get(body.email);
  const ok = user ? await verifyPassword(body.password, user.password_hash) : await dummyVerify(body.password);
  if (!ok) {
    recordFailure(key);
    if (user && !user.password_hash)
      throw unauthorized('This account has no password yet. Continue on the device you bought on and set one in Account, or ask us to send you a password.');
    throw unauthorized('Wrong email or password');
  }
  failures.delete(key);
  if (!user.is_active) throw unauthorized('This account is disabled. Contact support.');
  startSession(req, res, user);
  res.json({ user: publicUser(user) });
});

r.post('/logout', (req, res) => {
  endSession(req, res);
  res.json({ ok: true });
});

r.get('/me', (req, res) => res.json({ user: publicUser(req.user) || null }));

r.patch('/me', requireAuth, async (req, res) => {
  const body = parse(
    z.object({
      name: name.optional(),
      phone,
      marketingOptIn: z.boolean().optional(),
      currentPassword: z.string().optional(),
      newPassword: password.optional(),
    }),
    req.body,
  );
  const u = req.user;
  if (body.newPassword) {
    // An account created at checkout has no password yet: it may set one without a current password
    if (u.password_hash && !(body.currentPassword && (await verifyPassword(body.currentPassword, u.password_hash))))
      throw badRequest('Current password is incorrect', { currentPassword: 'Current password is incorrect' });
    db().prepare('UPDATE users SET password_hash = ? WHERE id = ?')
      .run(await hashPassword(body.newPassword), u.id);
    // A new password signs out every other device
    db().prepare('DELETE FROM sessions WHERE user_id = ? AND id <> ?').run(u.id, req.sessionId);
  }
  if (body.marketingOptIn !== undefined && body.marketingOptIn !== Boolean(u.marketing_opt_in))
    db().prepare("UPDATE users SET marketing_opt_in = ?, marketing_opt_in_at = datetime('now') WHERE id = ?").run(body.marketingOptIn ? 1 : 0, u.id);
  db().prepare('UPDATE users SET name = COALESCE(?, name), phone = COALESCE(?, phone) WHERE id = ?').run(body.name ?? null, body.phone ?? null, u.id);
  const fresh = db().prepare('SELECT * FROM users WHERE id = ?').get(u.id);
  refreshSessionCookie(req, res, fresh);
  res.json({ user: publicUser(fresh) });
});

/* ---------- devices ---------- */

r.get('/sessions', requireAuth, (req, res) => {
  const rows = db().prepare('SELECT id, device, created_at, last_seen_at FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC').all(req.user.id);
  res.json({
    maxDevices: req.user.role === 'customer' ? config.maxDevices : null,
    sessions: rows.map((s) => ({ id: s.id, device: s.device, signedInAt: s.created_at, lastSeenAt: s.last_seen_at, current: s.id === req.sessionId })),
  });
});

r.delete('/sessions/:id', requireAuth, (req, res) => {
  const s = db().prepare('SELECT id FROM sessions WHERE id = ? AND user_id = ?').get(String(req.params.id), req.user.id);
  if (!s) throw notFound('Device not found');
  db().prepare('DELETE FROM sessions WHERE id = ?').run(s.id);
  audit(req, 'session.signout', 'user', req.user.id, {});
  res.json({ ok: true });
});

export default r;
