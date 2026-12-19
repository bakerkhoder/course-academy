import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { parse, z } from '../lib/validate.js';
import { requireAuth } from '../lib/auth.js';
import { badRequest, conflict, notFound, HttpError } from '../lib/errors.js';
import { createCheckout, getStatus, mockSetStatus } from '../lib/whish.js';
import { normalizeCode } from '../lib/crypto.js';
import { isEnrolled } from './courses.js';

const r = Router();

const newExternalId = () => `${Date.now()}${crypto.randomInt(100, 999)}`;

/**
 * Re-checks a payment with Whish and grants access exactly once.
 * Safe to call any number of times, from callbacks, redirects or polling.
 */
export async function syncPayment(p) {
  if (p.status !== 'pending') return p.status;
  const status = await getStatus({ externalId: p.external_id, currency: p.currency });
  if (status === 'pending') return status;
  db().transaction(() => {
    const changed = db()
      .prepare("UPDATE payments SET status = ?, updated_at = datetime('now') WHERE id = ? AND status = 'pending'")
      .run(status, p.id).changes;
    if (changed && status === 'success') {
      db()
        .prepare("INSERT OR IGNORE INTO enrollments (user_id, course_id, source, payment_id) VALUES (?,?,'payment',?)")
        .run(p.user_id, p.course_id, p.id);
    }
  })();
  return status;
}

const checkoutLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });

r.post('/checkout', requireAuth, checkoutLimiter, async (req, res) => {
  if (!config.whish.checkoutEnabled)
    throw new HttpError(503, 'Online payment is not available yet. Pay by Whish transfer or cash, then redeem the access code you receive.');
  const { courseId } = parse(z.object({ courseId: z.number().int().positive() }), req.body);
  const c = db().prepare("SELECT * FROM courses WHERE id = ? AND status = 'published'").get(courseId);
  if (!c) throw notFound('Course not found');
  if (c.price_cents <= 0) throw badRequest('This course is free');
  if (isEnrolled(req.user.id, c.id)) throw conflict('You already own this course');

  // Price always comes from the database, never from the browser
  const externalId = newExternalId();
  const info = db()
    .prepare('INSERT INTO payments (external_id, user_id, course_id, amount_cents, currency, provider) VALUES (?,?,?,?,?,?)')
    .run(externalId, req.user.id, c.id, c.price_cents, config.currency, `whish-${config.whish.mode}`);
  try {
    const { collectUrl } = await createCheckout({
      externalId,
      amount: c.price_cents / 100,
      currency: config.currency,
      invoice: `Course: ${c.title}`.slice(0, 120),
    });
    res.json({ collectUrl, externalId });
  } catch (e) {
    db().prepare("UPDATE payments SET status = 'failed', updated_at = datetime('now') WHERE id = ?").run(info.lastInsertRowid);
    throw e;
  }
});

/** Polled by the return page. Only the payer can see their payment. */
r.get('/:externalId/status', requireAuth, async (req, res) => {
  const p = db().prepare('SELECT * FROM payments WHERE external_id = ? AND user_id = ?').get(String(req.params.externalId), req.user.id);
  if (!p) throw notFound('Payment not found');
  const status = await syncPayment(p);
  const course = db().prepare('SELECT slug, title FROM courses WHERE id = ?').get(p.course_id);
  res.json({ status, course });
});

/** Server-to-server notification from Whish. We ignore its body and verify with Whish directly. */
async function callback(req, res) {
  const externalId = String(req.query.externalId || req.body?.externalId || '');
  const p = db().prepare('SELECT * FROM payments WHERE external_id = ?').get(externalId);
  if (p) await syncPayment(p).catch((e) => console.error('[whish] callback sync failed', e.message));
  res.json({ ok: true });
}
r.get('/callback', callback);
r.post('/callback', callback);

/** Development-only simulator used by /payment/mock. Disabled unless WHISH_MODE=mock. */
r.post('/mock/:externalId', requireAuth, (req, res) => {
  const { result } = parse(z.object({ result: z.enum(['success', 'failed']) }), req.body);
  const p = db().prepare('SELECT 1 FROM payments WHERE external_id = ? AND user_id = ?').get(req.params.externalId, req.user.id);
  if (!p) throw notFound();
  mockSetStatus(req.params.externalId, result);
  res.json({ ok: true });
});

/* ---------------- One-time access codes ---------------- */

// Codes have ~64 bits of entropy; the limiter makes guessing pointless anyway
const redeemLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many attempts. Please wait 15 minutes.' } });

export const redeemRouter = Router();
redeemRouter.post('/redeem', requireAuth, redeemLimiter, (req, res) => {
  const { code } = parse(z.object({ code: z.string().trim().min(6).max(40) }), req.body);
  const normalized = normalizeCode(code);
  const result = db().transaction(() => {
    const ac = db().prepare('SELECT * FROM access_codes WHERE code = ?').get(normalized);
    if (!ac || ac.revoked) throw badRequest('This code is not valid');
    if (ac.redeemed_by) throw badRequest(ac.redeemed_by === req.user.id ? 'You already used this code' : 'This code has already been used');
    if (ac.expires_at && ac.expires_at < new Date().toISOString()) throw badRequest('This code has expired');
    const c = db().prepare('SELECT id, slug, title FROM courses WHERE id = ?').get(ac.course_id);
    // Name the course: the code may be for a different course than the page the customer came from
    if (isEnrolled(req.user.id, c.id)) throw conflict(`This code is for “${c.title}”, which you already own. The code was not used. Keep it for someone else.`);
    // Conditional update = the code can only ever be consumed once, even under concurrent requests
    const ok = db()
      .prepare("UPDATE access_codes SET redeemed_by = ?, redeemed_at = datetime('now') WHERE id = ? AND redeemed_by IS NULL")
      .run(req.user.id, ac.id).changes;
    if (!ok) throw badRequest('This code has already been used');
    db().prepare("INSERT INTO enrollments (user_id, course_id, source, code_id) VALUES (?,?,'code',?)").run(req.user.id, c.id, ac.id);
    return c;
  })();
  res.json({ course: result });
});

export default r;
