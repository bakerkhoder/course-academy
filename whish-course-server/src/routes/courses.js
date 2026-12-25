import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from '../db/index.js';
import { parse, z } from '../lib/validate.js';
import { isStaff, requireAuth } from '../lib/auth.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';

const r = Router();

export const COURSE_CARD_SQL = `
  SELECT c.id, c.slug, c.title, c.subtitle, c.category, c.level, c.price_cents, c.thumbnail_url, c.status, c.published_at,
         (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
         (SELECT COALESCE(SUM(duration_seconds),0) FROM lessons l WHERE l.course_id = c.id) AS total_seconds,
         (SELECT youtube_id FROM lessons l WHERE l.course_id = c.id ORDER BY position LIMIT 1) AS first_video,
         (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) AS students,
         (SELECT ROUND(AVG(rating),1) FROM reviews rv WHERE rv.course_id = c.id) AS rating,
         (SELECT COUNT(*) FROM reviews rv WHERE rv.course_id = c.id) AS review_count
  FROM courses c`;

export function toCard(c) {
  return {
    id: c.id,
    slug: c.slug,
    title: c.title,
    subtitle: c.subtitle,
    category: c.category,
    level: c.level,
    price: c.price_cents / 100,
    priceCents: c.price_cents,
    thumbnailUrl: c.thumbnail_url || (c.first_video ? `https://i.ytimg.com/vi/${c.first_video}/hqdefault.jpg` : null),
    status: c.status,
    lessonCount: c.lesson_count,
    totalSeconds: c.total_seconds,
    students: c.students,
    rating: c.rating,
    reviewCount: c.review_count,
  };
}

export const isEnrolled = (userId, courseId) =>
  Boolean(userId && db().prepare('SELECT 1 FROM enrollments WHERE user_id = ? AND course_id = ?').get(userId, courseId));

/** Who may watch everything in a course: enrolled customers, staff (to review content) */
export const canWatchCourse = (user, course) => Boolean(user && (isStaff(user) || isEnrolled(user.id, course.id)));

r.get('/', (req, res) => {
  const q = parse(z.object({ q: z.string().max(100).optional(), category: z.string().max(60).optional() }), req.query);
  const where = ["c.status = 'published'"];
  const args = [];
  if (q.q) {
    where.push('(c.title LIKE ? OR c.subtitle LIKE ? OR c.description LIKE ?)');
    args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`);
  }
  if (q.category) {
    where.push('c.category = ?');
    args.push(q.category);
  }
  const rows = db().prepare(`${COURSE_CARD_SQL} WHERE ${where.join(' AND ')} ORDER BY c.published_at DESC`).all(...args);
  const categories = db().prepare("SELECT category, COUNT(*) n FROM courses WHERE status='published' GROUP BY category ORDER BY n DESC").all();
  res.json({ courses: rows.map(toCard), categories: categories.map((c) => c.category) });
});

r.get('/:slug', (req, res) => {
  const course = db().prepare(`${COURSE_CARD_SQL} WHERE c.slug = ?`).get(req.params.slug);
  if (!course || (course.status !== 'published' && !isStaff(req.user))) throw notFound('Course not found');
  const full = db().prepare('SELECT description, created_by FROM courses WHERE id = ?').get(course.id);
  const enrolled = isEnrolled(req.user?.id, course.id);
  const canWatch = canWatchCourse(req.user, course);

  const lessons = db()
    .prepare(
      `SELECT l.id, l.title, l.description, l.position, l.duration_seconds, l.aspect_ratio, l.is_preview, l.youtube_id,
              p.completed_at, p.position_seconds
       FROM lessons l LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.user_id = ?
       WHERE l.course_id = ? ORDER BY l.position, l.id`,
    )
    .all(req.user?.id ?? 0, course.id)
    .map((l) => ({
      id: l.id,
      title: l.title,
      description: l.description,
      durationSeconds: l.duration_seconds,
      aspectRatio: l.aspect_ratio,
      isPreview: Boolean(l.is_preview),
      locked: !(canWatch || l.is_preview),
      completed: Boolean(l.completed_at),
      // Only preview lessons expose a thumbnail publicly; the video id itself is never sent here
      thumbnailUrl: l.is_preview || canWatch ? `https://i.ytimg.com/vi/${l.youtube_id}/mqdefault.jpg` : null,
    }));

  const reviews = db()
    .prepare(
      `SELECT rv.id, rv.rating, rv.comment, rv.created_at, COALESCE(rv.author_name, u.name) AS name
       FROM reviews rv LEFT JOIN users u ON u.id = rv.user_id
       WHERE rv.course_id = ? ORDER BY rv.created_at DESC LIMIT 50`,
    )
    .all(course.id);
  const myReview = req.user ? db().prepare('SELECT rating, comment FROM reviews WHERE user_id = ? AND course_id = ?').get(req.user.id, course.id) : null;
  const instructor = full.created_by ? db().prepare('SELECT name FROM users WHERE id = ?').get(full.created_by)?.name : null;

  res.json({
    course: { ...toCard(course), description: full.description, instructor },
    lessons,
    enrolled,
    canWatch,
    reviews: reviews.map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.created_at, name: r.name })),
    myReview: myReview || null,
  });
});

/** Lightweight, privacy-friendly view counter (one per visitor per course per day). */
r.post('/:id/view', (req, res) => {
  const id = Number(req.params.id);
  const visitor = req.user ? `u${req.user.id}` : `a${crypto.createHash('sha256').update(`${req.ip}|${req.get('user-agent') || ''}`).digest('hex').slice(0, 16)}`;
  db().prepare('INSERT OR IGNORE INTO course_views (course_id, visitor) SELECT id, ? FROM courses WHERE id = ?').run(visitor, id);
  res.json({ ok: true });
});

r.post('/:id/reviews', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const body = parse(z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(2000).default('') }), req.body);
  if (!isEnrolled(req.user.id, id)) throw forbidden('Only students of this course can leave a review');
  db()
    .prepare(
      `INSERT INTO reviews (user_id, course_id, rating, comment) VALUES (?,?,?,?)
       ON CONFLICT(user_id, course_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, created_at = datetime('now')`,
    )
    .run(req.user.id, id, body.rating, body.comment);
  res.json({ ok: true });
});

/** Enroll in a free course with one click. */
r.post('/:id/enroll-free', requireAuth, (req, res) => {
  const c = db().prepare("SELECT * FROM courses WHERE id = ? AND status = 'published'").get(Number(req.params.id));
  if (!c) throw notFound('Course not found');
  if (c.price_cents > 0) throw badRequest('This course is not free');
  db().prepare("INSERT OR IGNORE INTO enrollments (user_id, course_id, source) VALUES (?,?,'free')").run(req.user.id, c.id);
  res.json({ ok: true });
});

export default r;
