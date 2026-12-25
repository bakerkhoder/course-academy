/** Admin-only: users, access codes, payments, enrollments, analytics, audit log. */
import { Router } from 'express';
import { db } from '../db/index.js';
import { parse, z, idParam } from '../lib/validate.js';
import crypto from 'node:crypto';
import { requireRole, publicUser, hashPassword } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { generateAccessCode } from '../lib/crypto.js';
import { badRequest, notFound } from '../lib/errors.js';
import { syncPayment } from './payments.js';
import { config } from '../config.js';
import { youtubeStatus } from '../lib/youtube.js';

const r = Router();
r.use(requireRole('admin'));

/* ---------------- users ---------------- */

r.get('/users', (req, res) => {
  const q = parse(z.object({ q: z.string().max(100).optional(), role: z.enum(['customer', 'employee', 'admin']).optional(), optIn: z.enum(['1']).optional() }), req.query);
  const where = ['1=1'];
  const args = [];
  if (q.q) {
    where.push('(u.email LIKE ? OR u.name LIKE ? OR u.phone LIKE ?)');
    args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`);
  }
  if (q.role) {
    where.push('u.role = ?');
    args.push(q.role);
  }
  // People who agreed to receive news about other courses
  if (q.optIn) where.push('u.marketing_opt_in = 1');
  const rows = db()
    .prepare(
      `SELECT u.*,
         (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) AS courses,
         (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id) AS devices,
         (SELECT COALESCE(SUM(amount_cents),0) FROM payments p WHERE p.user_id = u.id AND p.status='success')
           + (SELECT COALESCE(SUM(amount_cents),0) FROM access_codes a WHERE a.redeemed_by = u.id) AS spent_cents
       FROM users u WHERE ${where.join(' AND ')} ORDER BY u.created_at DESC LIMIT 500`,
    )
    .all(...args);
  res.json({
    users: rows.map((u) => ({
      ...publicUser(u), isActive: Boolean(u.is_active), lastLoginAt: u.last_login_at, courses: u.courses, spent: u.spent_cents / 100,
      devices: u.devices, signupMethod: u.signup_method, marketingOptInAt: u.marketing_opt_in_at,
    })),
  });
});

r.get('/users/:id', (req, res) => {
  const u = db().prepare('SELECT * FROM users WHERE id = ?').get(parse(idParam, req.params.id));
  if (!u) throw notFound();
  const enrollments = db()
    .prepare(
      `SELECT e.id, e.source, e.created_at, c.id course_id, c.title,
         (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) total,
         (SELECT COUNT(*) FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id WHERE l.course_id = c.id AND p.user_id = e.user_id AND p.completed_at IS NOT NULL) done
       FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.user_id = ? ORDER BY e.created_at DESC`,
    )
    .all(u.id);
  const sessions = db().prepare('SELECT id, device, created_at, last_seen_at FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC').all(u.id)
    .map((x) => ({ id: x.id, device: x.device, signedInAt: x.created_at, lastSeenAt: x.last_seen_at }));
  res.json({
    user: { ...publicUser(u), isActive: Boolean(u.is_active), lastLoginAt: u.last_login_at, signupMethod: u.signup_method, marketingOptInAt: u.marketing_opt_in_at },
    enrollments, sessions, maxDevices: u.role === 'customer' ? config.maxDevices : null,
  });
});

r.patch('/users/:id', (req, res) => {
  const id = parse(idParam, req.params.id);
  const b = parse(z.object({ role: z.enum(['customer', 'employee', 'admin']).optional(), isActive: z.boolean().optional() }), req.body);
  if (id === req.user.id && (b.role && b.role !== 'admin' || b.isActive === false)) throw badRequest('You cannot remove your own admin access');
  const u = db().prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!u) throw notFound();
  db()
    .prepare('UPDATE users SET role = COALESCE(?, role), is_active = COALESCE(?, is_active), token_version = token_version + 1 WHERE id = ?')
    .run(b.role ?? null, b.isActive === undefined ? null : b.isActive ? 1 : 0, id);
    db().prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  audit(req, 'user.update', 'user', id, { email: u.email, ...b });
  res.json({ ok: true });
});

/** No email service needed: the admin gets a one-off temporary password to send to the user. */
r.post('/users/:id/reset-password', async (req, res) => {
  const u = db().prepare('SELECT * FROM users WHERE id = ?').get(parse(idParam, req.params.id));
  if (!u) throw notFound();
  const temp = crypto.randomBytes(9).toString('base64url'); // 12 characters
  db().prepare('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?').run(await hashPassword(temp), u.id);
  db().prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  audit(req, 'user.reset-password', 'user', u.id, { email: u.email });
  res.json({ password: temp });
});

/** Signs the person out on every device (e.g. they suspect their account is shared). */
r.post('/users/:id/sessions/reset', (req, res) => {
  const u = db().prepare('SELECT id, email FROM users WHERE id = ?').get(parse(idParam, req.params.id));
  if (!u) throw notFound();
  const n = db().prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id).changes;
  audit(req, 'user.signout-all', 'user', u.id, { email: u.email, devices: n });
  res.json({ ok: true, devices: n });
});

r.post('/enrollments', (req, res) => {
  const b = parse(z.object({ userId: z.number().int(), courseId: z.number().int() }), req.body);
  const info = db().prepare("INSERT OR IGNORE INTO enrollments (user_id, course_id, source) VALUES (?,?,'admin')").run(b.userId, b.courseId);
  if (!info.changes) throw badRequest('This user already has the course');
  audit(req, 'enrollment.grant', 'user', b.userId, { courseId: b.courseId });
  res.status(201).json({ ok: true });
});

r.delete('/enrollments/:id', (req, res) => {
  const e = db().prepare('SELECT * FROM enrollments WHERE id = ?').get(parse(idParam, req.params.id));
  if (!e) throw notFound();
  db().prepare('DELETE FROM enrollments WHERE id = ?').run(e.id);
  audit(req, 'enrollment.revoke', 'user', e.user_id, { courseId: e.course_id });
  res.json({ ok: true });
});

/* ---------------- access codes ---------------- */

r.get('/codes', (req, res) => {
  const q = parse(z.object({ status: z.enum(['all', 'unused', 'used', 'revoked']).default('all'), courseId: z.coerce.number().int().optional() }), req.query);
  const where = ['1=1'];
  const args = [];
  if (q.status === 'unused') where.push('a.redeemed_by IS NULL AND a.revoked = 0');
  if (q.status === 'used') where.push('a.redeemed_by IS NOT NULL');
  if (q.status === 'revoked') where.push('a.revoked = 1');
  if (q.courseId) {
    where.push('a.course_id = ?');
    args.push(q.courseId);
  }
  const rows = db()
    .prepare(
      `SELECT a.*, c.title course_title, u.name redeemer_name, u.email redeemer_email, cb.name creator_name
       FROM access_codes a JOIN courses c ON c.id = a.course_id
       LEFT JOIN users u ON u.id = a.redeemed_by LEFT JOIN users cb ON cb.id = a.created_by
       WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC, a.id DESC LIMIT 1000`,
    )
    .all(...args);
  res.json({
    codes: rows.map((a) => ({
      id: a.id, code: a.code, courseId: a.course_id, courseTitle: a.course_title, note: a.note, amount: a.amount_cents / 100,
      createdAt: a.created_at, createdBy: a.creator_name, expiresAt: a.expires_at, revoked: Boolean(a.revoked),
      redeemedAt: a.redeemed_at, redeemedBy: a.redeemed_by ? { name: a.redeemer_name, email: a.redeemer_email } : null,
    })),
  });
});

r.post('/codes', (req, res) => {
  const b = parse(
    z.object({
      courseId: z.number().int().positive(),
      count: z.number().int().min(1).max(200).default(1),
      note: z.string().trim().max(200).default(''),
      amount: z.number().min(0).max(100000).optional(),
      expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
    }),
    req.body,
  );
  const c = db().prepare('SELECT * FROM courses WHERE id = ?').get(b.courseId);
  if (!c) throw notFound('Course not found');
  const expires = b.expiresInDays ? new Date(Date.now() + b.expiresInDays * 86400_000).toISOString() : null;
  const amountCents = Math.round((b.amount ?? c.price_cents / 100) * 100);
  const ins = db().prepare('INSERT INTO access_codes (code, course_id, note, amount_cents, created_by, expires_at) VALUES (?,?,?,?,?,?)');
  const codes = db().transaction(() => {
    const out = [];
    while (out.length < b.count) {
      const code = generateAccessCode();
      try {
        ins.run(code, c.id, b.note, amountCents, req.user.id, expires);
        out.push(code);
      } catch (e) {
        if (!String(e.message).includes('UNIQUE')) throw e; // astronomically rare collision: retry
      }
    }
    return out;
  })();
  audit(req, 'codes.create', 'course', c.id, { count: codes.length, note: b.note });
  res.status(201).json({ codes, courseTitle: c.title });
});

r.post('/codes/:id/revoke', (req, res) => {
  const a = db().prepare('SELECT * FROM access_codes WHERE id = ?').get(parse(idParam, req.params.id));
  if (!a) throw notFound();
  if (a.redeemed_by) throw badRequest('This code was already used. Remove the enrollment from the user page instead.');
  db().prepare('UPDATE access_codes SET revoked = 1 WHERE id = ?').run(a.id);
  audit(req, 'code.revoke', 'code', a.id, { code: a.code });
  res.json({ ok: true });
});

/* ---------------- payments ---------------- */

r.get('/payments', (req, res) => {
  const q = parse(z.object({ status: z.enum(['all', 'pending', 'success', 'failed']).default('all') }), req.query);
  const rows = db()
    .prepare(
      `SELECT p.*, u.name, u.email, c.title FROM payments p JOIN users u ON u.id = p.user_id JOIN courses c ON c.id = p.course_id
       ${q.status === 'all' ? '' : 'WHERE p.status = ?'} ORDER BY p.created_at DESC LIMIT 1000`,
    )
    .all(...(q.status === 'all' ? [] : [q.status]));
  res.json({
    payments: rows.map((p) => ({
      id: p.id, externalId: p.external_id, amount: p.amount_cents / 100, currency: p.currency, provider: p.provider, status: p.status,
      createdAt: p.created_at, updatedAt: p.updated_at, user: { id: p.user_id, name: p.name, email: p.email }, course: { id: p.course_id, title: p.title },
    })),
  });
});

/** Ask Whish again about a payment stuck in "pending" (e.g. the customer closed the tab). */
r.post('/payments/:id/recheck', async (req, res) => {
  const p = db().prepare('SELECT * FROM payments WHERE id = ?').get(parse(idParam, req.params.id));
  if (!p) throw notFound();
  const status = await syncPayment(p);
  audit(req, 'payment.recheck', 'payment', p.id, { status });
  res.json({ status });
});

/* ---------------- analytics ---------------- */

r.get('/analytics', (req, res) => {
  const { days } = parse(z.object({ days: z.coerce.number().int().min(7).max(730).default(30) }), req.query);
  const since = `-${days} days`;
  const prevSince = `-${days * 2} days`;
  const one = (sql, ...a) => db().prepare(sql).get(...a);

  const revenueBetween = (from, to) =>
    one(
      `SELECT
        (SELECT COALESCE(SUM(amount_cents),0) FROM payments WHERE status='success' AND updated_at >= datetime('now', ?) AND updated_at < datetime('now', ?)) +
        (SELECT COALESCE(SUM(amount_cents),0) FROM access_codes WHERE redeemed_at >= datetime('now', ?) AND redeemed_at < datetime('now', ?)) AS cents`,
      from, to, from, to,
    ).cents;
  const countBetween = (table, col, from, to) =>
    one(`SELECT COUNT(*) n FROM ${table} WHERE ${col} >= datetime('now', ?) AND ${col} < datetime('now', ?)`, from, to).n;

  const kpi = (fn) => ({ value: fn(since, '+1 day'), previous: fn(prevSince, since) });
  const revenue = kpi((a, b) => revenueBetween(a, b) / 100);
  const enrollments = kpi((a, b) => countBetween('enrollments', 'created_at', a, b));
  const newUsers = kpi((a, b) => one(`SELECT COUNT(*) n FROM users WHERE role='customer' AND created_at >= datetime('now', ?) AND created_at < datetime('now', ?)`, a, b).n);
  const activeLearners = kpi((a, b) => one(`SELECT COUNT(DISTINCT user_id) n FROM lesson_progress WHERE updated_at >= datetime('now', ?) AND updated_at < datetime('now', ?)`, a, b).n);
  const viewers = one(`SELECT COUNT(DISTINCT visitor || course_id) n FROM course_views WHERE day >= date('now', ?)`, since).n;
  const paidEnrollments = one(`SELECT COUNT(*) n FROM enrollments WHERE source IN ('payment','code') AND created_at >= datetime('now', ?)`, since).n;

  // Daily series with gaps filled, so the chart shows quiet days as zero
  const series = db()
    .prepare(
      `WITH RECURSIVE d(day) AS (SELECT date('now', ?) UNION ALL SELECT date(day, '+1 day') FROM d WHERE day < date('now'))
       SELECT d.day,
         (SELECT COALESCE(SUM(amount_cents),0) FROM payments p WHERE p.status='success' AND date(p.updated_at) = d.day) / 100.0 AS whish,
         (SELECT COALESCE(SUM(amount_cents),0) FROM access_codes a WHERE date(a.redeemed_at) = d.day) / 100.0 AS codes,
         (SELECT COUNT(*) FROM enrollments e WHERE date(e.created_at) = d.day) AS enrollments,
         (SELECT COUNT(DISTINCT visitor) FROM course_views v WHERE v.day = d.day) AS visitors
       FROM d`,
    )
    .all(`-${days - 1} days`);

  const bySource = db().prepare(`SELECT source, COUNT(*) n FROM enrollments WHERE created_at >= datetime('now', ?) GROUP BY source`).all(since);

  const courses = db()
    .prepare(
      `SELECT c.id, c.title, c.status, c.price_cents,
         (SELECT COUNT(DISTINCT visitor) FROM course_views v WHERE v.course_id = c.id AND v.day >= date('now', $since)) visitors,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.created_at >= datetime('now', $since)) enrollments,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) total_students,
         ((SELECT COALESCE(SUM(amount_cents),0) FROM payments p WHERE p.course_id = c.id AND p.status='success' AND p.updated_at >= datetime('now', $since)) +
          (SELECT COALESCE(SUM(amount_cents),0) FROM access_codes a WHERE a.course_id = c.id AND a.redeemed_at >= datetime('now', $since))) / 100.0 revenue,
         (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.course_id = c.id) rating,
         (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) lessons,
         (SELECT COUNT(*) FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id
            JOIN enrollments e ON e.user_id = p.user_id AND e.course_id = c.id
            WHERE l.course_id = c.id AND p.completed_at IS NOT NULL) completed_views
       FROM courses c WHERE c.status != 'archived' ORDER BY revenue DESC, total_students DESC`,
    )
    .all({ since })
    .map((c) => ({
      id: c.id, title: c.title, status: c.status, price: c.price_cents / 100, visitors: c.visitors, enrollments: c.enrollments,
      totalStudents: c.total_students, revenue: c.revenue, rating: c.rating, lessons: c.lessons,
      conversion: c.visitors ? c.enrollments / c.visitors : null,
      // average share of lessons finished per student
      completion: c.total_students && c.lessons ? c.completed_views / (c.total_students * c.lessons) : null,
    }));

  const pendingPayments = one("SELECT COUNT(*) n FROM payments WHERE status='pending' AND created_at < datetime('now','-30 minutes')").n;
  const unusedCodes = one("SELECT COUNT(*) n FROM access_codes WHERE redeemed_by IS NULL AND revoked = 0 AND (expires_at IS NULL OR expires_at > ?)", new Date().toISOString()).n;
  const reviewQueue = one("SELECT COUNT(*) n FROM courses WHERE status='review'").n;

  res.json({
    days,
    kpis: { revenue, enrollments, newUsers, activeLearners, conversion: viewers ? paidEnrollments / viewers : null, viewers },
    series,
    bySource,
    courses,
    alerts: { pendingPayments, unusedCodes, reviewQueue },
  });
});

/** Where do students stop? Completion count for each lesson of a course. */
r.get('/analytics/courses/:id/funnel', (req, res) => {
  const id = parse(idParam, req.params.id);
  const students = db().prepare('SELECT COUNT(*) n FROM enrollments WHERE course_id = ?').get(id).n;
  const lessons = db()
    .prepare(
      `SELECT l.id, l.title, l.position,
         (SELECT COUNT(*) FROM lesson_progress p WHERE p.lesson_id = l.id AND (p.position_seconds > 0 OR p.completed_at IS NOT NULL)) started,
         (SELECT COUNT(*) FROM lesson_progress p WHERE p.lesson_id = l.id AND p.completed_at IS NOT NULL) completed
       FROM lessons l WHERE l.course_id = ? ORDER BY l.position, l.id`,
    )
    .all(id);
  res.json({ students, lessons });
});

r.get('/system', (_req, res) => res.json({ whishMode: config.whish.mode, currency: config.currency, youtube: youtubeStatus() }));

r.get('/audit', (_req, res) => {
  const rows = db()
    .prepare(`SELECT a.*, u.name, u.email FROM audit_log a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 300`)
    .all();
  res.json({ entries: rows.map((a) => ({ id: a.id, action: a.action, entity: a.entity, entityId: a.entity_id, meta: a.meta ? JSON.parse(a.meta) : null, createdAt: a.created_at, user: a.name ? { name: a.name, email: a.email } : null })) });
});

export default r;
