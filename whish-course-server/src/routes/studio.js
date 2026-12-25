/**
 * Studio = content management. Available to admins and employees.
 * Employees can only edit courses they created and cannot publish (an admin approves).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { db } from '../db/index.js';
import { config } from '../config.js';
import { parse, z, idParam } from '../lib/validate.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { uniqueCourseSlug } from '../lib/slug.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import {
  lookupVideo, parseYouTubeId, uploadToYouTube, youtubeAuthUrl, youtubeDisconnect, youtubeHandleCallback,
  youtubeStatus, youtubeUploadConfigured,
} from '../lib/youtube.js';
import { COURSE_CARD_SQL, toCard } from './courses.js';

const r = Router();
const staff = requireRole('admin', 'employee');

function loadCourseForEdit(req, id) {
  const c = db().prepare('SELECT * FROM courses WHERE id = ?').get(id);
  if (!c) throw notFound('Course not found');
  if (req.user.role !== 'admin' && c.created_by !== req.user.id) throw forbidden('You can only edit your own courses');
  return c;
}

const courseInput = z.object({
  title: z.string().trim().min(3, 'Title is too short').max(120),
  subtitle: z.string().trim().max(200).default(''),
  description: z.string().trim().max(20000).default(''),
  category: z.string().trim().min(1).max(60).default('General'),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced', 'All levels']).default('All levels'),
  price: z.number().min(0).max(100000),
  thumbnailUrl: z.string().trim().max(500).nullable().optional(),
  status: z.enum(['draft', 'review', 'published', 'archived']).optional(),
});

function checkStatusChange(req, status) {
  if (status && ['published', 'archived'].includes(status) && req.user.role !== 'admin')
    throw forbidden('Only an admin can publish or archive. Set it to "review" to request publishing.');
}

/* ---------------- courses ---------------- */

r.get('/courses', staff, (req, res) => {
  const mine = req.user.role === 'admin' ? '' : 'WHERE c.created_by = ?';
  const rows = db().prepare(`${COURSE_CARD_SQL} ${mine} ORDER BY c.updated_at DESC`).all(...(mine ? [req.user.id] : []));
  res.json({ courses: rows.map(toCard) });
});

r.post('/courses', staff, (req, res) => {
  const b = parse(courseInput, req.body);
  checkStatusChange(req, b.status);
  const info = db()
    .prepare(
      `INSERT INTO courses (slug, title, subtitle, description, category, level, price_cents, thumbnail_url, status, created_by, published_at)
       VALUES (?,?,?,?,?,?,?,?,?,?, CASE WHEN ? = 'published' THEN datetime('now') END)`,
    )
    .run(uniqueCourseSlug(b.title), b.title, b.subtitle, b.description, b.category, b.level, Math.round(b.price * 100), b.thumbnailUrl || null, b.status || 'draft', req.user.id, b.status || 'draft');
  audit(req, 'course.create', 'course', Number(info.lastInsertRowid), { title: b.title });
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

r.get('/courses/:id', staff, (req, res) => {
  const c = loadCourseForEdit(req, parse(idParam, req.params.id));
  const lessons = db().prepare('SELECT * FROM lessons WHERE course_id = ? ORDER BY position, id').all(c.id);
  res.json({
    course: {
      id: c.id, slug: c.slug, title: c.title, subtitle: c.subtitle, description: c.description, category: c.category,
      level: c.level, price: c.price_cents / 100, thumbnailUrl: c.thumbnail_url, status: c.status, createdBy: c.created_by,
    },
    lessons: lessons.map((l) => ({
      id: l.id, title: l.title, description: l.description, position: l.position, youtubeId: l.youtube_id,
      durationSeconds: l.duration_seconds, aspectRatio: l.aspect_ratio, isPreview: Boolean(l.is_preview),
    })),
  });
});

r.put('/courses/:id', staff, (req, res) => {
  const c = loadCourseForEdit(req, parse(idParam, req.params.id));
  const b = parse(courseInput, req.body);
  checkStatusChange(req, b.status && b.status !== c.status ? b.status : null);
  const status = b.status || c.status;
  db()
    .prepare(
      `UPDATE courses SET slug = ?, title = ?, subtitle = ?, description = ?, category = ?, level = ?, price_cents = ?, thumbnail_url = ?,
         status = ?, updated_at = datetime('now'),
         published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN datetime('now') ELSE published_at END
       WHERE id = ?`,
    )
    .run(c.title === b.title ? c.slug : uniqueCourseSlug(b.title, c.id), b.title, b.subtitle, b.description, b.category, b.level, Math.round(b.price * 100), b.thumbnailUrl || null, status, status, c.id);
  audit(req, status !== c.status ? `course.${status}` : 'course.update', 'course', c.id, { title: b.title, price: b.price });
  res.json({ ok: true });
});

r.delete('/courses/:id', staff, (req, res) => {
  const c = loadCourseForEdit(req, parse(idParam, req.params.id));
  const sold = db().prepare('SELECT COUNT(*) n FROM enrollments WHERE course_id = ?').get(c.id).n;
  // Never destroy something customers paid for — archive it instead
  if (sold > 0) throw badRequest(`${sold} student(s) own this course. Archive it instead of deleting.`);
  db().prepare('DELETE FROM courses WHERE id = ?').run(c.id);
  audit(req, 'course.delete', 'course', c.id, { title: c.title });
  res.json({ ok: true });
});

/* ---------------- lessons ---------------- */

const lessonInput = z.object({
  title: z.string().trim().min(1, 'Add a title').max(200),
  description: z.string().trim().max(5000).default(''),
  youtubeUrl: z.string().trim().min(5, 'Paste a YouTube link').max(300),
  isPreview: z.boolean().default(false),
  aspectRatio: z.number().min(0.2).max(5).optional(),
  durationSeconds: z.number().int().min(0).max(86400).nullable().optional(),
});

r.get('/youtube/lookup', staff, async (req, res) => {
  const { url } = parse(z.object({ url: z.string().min(5).max(300) }), req.query);
  res.json(await lookupVideo(url));
});

r.post('/courses/:id/lessons', staff, async (req, res) => {
  const c = loadCourseForEdit(req, parse(idParam, req.params.id));
  const b = parse(lessonInput, req.body);
  const youtubeId = parseYouTubeId(b.youtubeUrl);
  if (!youtubeId) throw badRequest('That does not look like a YouTube link', { youtubeUrl: 'Invalid YouTube link' });
  let { aspectRatio, durationSeconds } = b;
  if (!aspectRatio || durationSeconds == null) {
    const info = await lookupVideo(youtubeId).catch(() => null);
    aspectRatio ??= info?.aspectRatio;
    durationSeconds ??= info?.durationSeconds;
  }
  const pos = db().prepare('SELECT COALESCE(MAX(position), 0) + 1 p FROM lessons WHERE course_id = ?').get(c.id).p;
  const info = db()
    .prepare('INSERT INTO lessons (course_id, title, description, position, youtube_id, duration_seconds, aspect_ratio, is_preview) VALUES (?,?,?,?,?,?,?,?)')
    .run(c.id, b.title, b.description, pos, youtubeId, durationSeconds ?? null, aspectRatio ?? 16 / 9, b.isPreview ? 1 : 0);
  db().prepare("UPDATE courses SET updated_at = datetime('now') WHERE id = ?").run(c.id);
  audit(req, 'lesson.create', 'course', c.id, { lesson: b.title });
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

function loadLessonForEdit(req, id) {
  const l = db().prepare('SELECT * FROM lessons WHERE id = ?').get(id);
  if (!l) throw notFound('Lesson not found');
  loadCourseForEdit(req, l.course_id);
  return l;
}

r.put('/lessons/:id', staff, (req, res) => {
  const l = loadLessonForEdit(req, parse(idParam, req.params.id));
  const b = parse(lessonInput, req.body);
  const youtubeId = parseYouTubeId(b.youtubeUrl);
  if (!youtubeId) throw badRequest('That does not look like a YouTube link', { youtubeUrl: 'Invalid YouTube link' });
  db()
    .prepare('UPDATE lessons SET title=?, description=?, youtube_id=?, is_preview=?, aspect_ratio=?, duration_seconds=? WHERE id=?')
    .run(b.title, b.description, youtubeId, b.isPreview ? 1 : 0, b.aspectRatio ?? l.aspect_ratio, b.durationSeconds === undefined ? l.duration_seconds : b.durationSeconds, l.id);
  audit(req, 'lesson.update', 'course', l.course_id, { lesson: b.title });
  res.json({ ok: true });
});

r.delete('/lessons/:id', staff, (req, res) => {
  const l = loadLessonForEdit(req, parse(idParam, req.params.id));
  db().prepare('DELETE FROM lessons WHERE id = ?').run(l.id);
  audit(req, 'lesson.delete', 'course', l.course_id, { lesson: l.title });
  res.json({ ok: true });
});

r.put('/courses/:id/lessons/order', staff, (req, res) => {
  const c = loadCourseForEdit(req, parse(idParam, req.params.id));
  const { ids } = parse(z.object({ ids: z.array(z.number().int()).max(1000) }), req.body);
  const upd = db().prepare('UPDATE lessons SET position = ? WHERE id = ? AND course_id = ?');
  db().transaction(() => ids.forEach((id, i) => upd.run(i + 1, id, c.id)))();
  res.json({ ok: true });
});

/* ---------------- reviews ---------------- */
// Staff can add reviews on behalf of people who sent feedback another way (name + rating + comment),
// edit those, and remove any review (moderation). Customer-written reviews are never edited by staff.

const reviewInput = z.object({
  authorName: z.string().trim().min(2, 'Enter the person\'s name').max(80),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).default(''),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD').optional().or(z.literal('')),
});

function loadReviewForEdit(req, id) {
  const rv = db().prepare('SELECT * FROM reviews WHERE id = ?').get(id);
  if (!rv) throw notFound('Review not found');
  loadCourseForEdit(req, rv.course_id);
  return rv;
}

r.get('/courses/:id/reviews', staff, (req, res) => {
  const c = loadCourseForEdit(req, parse(idParam, req.params.id));
  const rows = db()
    .prepare(
      `SELECT rv.id, rv.rating, rv.comment, rv.created_at, rv.user_id, rv.author_name, u.name AS user_name, u.email, a.name AS added_by_name
       FROM reviews rv LEFT JOIN users u ON u.id = rv.user_id LEFT JOIN users a ON a.id = rv.added_by
       WHERE rv.course_id = ? ORDER BY rv.created_at DESC, rv.id DESC`,
    )
    .all(c.id);
  res.json({
    reviews: rows.map((x) => ({
      id: x.id, rating: x.rating, comment: x.comment, createdAt: x.created_at,
      name: x.author_name ?? x.user_name, email: x.user_id ? x.email : null,
      source: x.user_id ? 'customer' : 'staff', addedBy: x.added_by_name || null,
    })),
  });
});

r.post('/courses/:id/reviews', staff, (req, res) => {
  const c = loadCourseForEdit(req, parse(idParam, req.params.id));
  const b = parse(reviewInput, req.body);
  const info = db()
    .prepare(`INSERT INTO reviews (course_id, rating, comment, author_name, added_by, created_at)
              VALUES (?,?,?,?,?, COALESCE(?, datetime('now')))`)
    .run(c.id, b.rating, b.comment, b.authorName, req.user.id, b.date ? `${b.date} 12:00:00` : null);
  audit(req, 'review.add', 'review', Number(info.lastInsertRowid), { course: c.id, name: b.authorName });
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

r.put('/reviews/:id', staff, (req, res) => {
  const rv = loadReviewForEdit(req, parse(idParam, req.params.id));
  if (rv.user_id) throw forbidden('Reviews written by customers cannot be edited, only removed');
  const b = parse(reviewInput, req.body);
  db()
    .prepare('UPDATE reviews SET rating=?, comment=?, author_name=?, created_at=COALESCE(?, created_at) WHERE id=?')
    .run(b.rating, b.comment, b.authorName, b.date ? `${b.date} 12:00:00` : null, rv.id);
  audit(req, 'review.edit', 'review', rv.id, { name: b.authorName });
  res.json({ ok: true });
});

r.delete('/reviews/:id', staff, (req, res) => {
  const rv = loadReviewForEdit(req, parse(idParam, req.params.id));
  db().prepare('DELETE FROM reviews WHERE id = ?').run(rv.id);
  audit(req, 'review.delete', 'review', rv.id, { course: rv.course_id, source: rv.user_id ? 'customer' : 'staff' });
  res.json({ ok: true });
});

/* ---------------- file uploads ---------------- */

const tmpDir = path.join(config.dataDir, 'tmp');
fs.mkdirSync(tmpDir, { recursive: true });
fs.mkdirSync(config.uploadsDir, { recursive: true });

const videoUpload = multer({
  dest: tmpDir,
  limits: { fileSize: config.youtube.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, f, cb) => cb(null, /^video\//.test(f.mimetype)),
});

/** Upload a video file from the website → YouTube (unlisted) → new lesson. */
r.post('/courses/:id/lessons/upload', staff, (req, _res, next) => {
  if (!youtubeUploadConfigured()) throw badRequest('YouTube upload is not set up on the server. Paste a YouTube link instead.');
  loadCourseForEdit(req, parse(idParam, req.params.id));
  next();
}, videoUpload.single('video'), async (req, res) => {
  if (!req.file) throw badRequest('Choose a video file');
  try {
    const b = parse(
      z.object({
        title: z.string().trim().min(1).max(100),
        description: z.string().trim().max(5000).default(''),
        isPreview: z.enum(['true', 'false']).default('false'),
        aspectRatio: z.coerce.number().min(0.2).max(5).optional(),
        durationSeconds: z.coerce.number().int().min(0).max(86400).optional(),
      }),
      req.body,
    );
    const { youtubeId, privacyStatus } = await uploadToYouTube({ filePath: req.file.path, mimeType: req.file.mimetype, title: b.title, description: b.description });
    const courseId = Number(req.params.id);
    const pos = db().prepare('SELECT COALESCE(MAX(position), 0) + 1 p FROM lessons WHERE course_id = ?').get(courseId).p;
    const info = db()
      .prepare('INSERT INTO lessons (course_id, title, description, position, youtube_id, duration_seconds, aspect_ratio, is_preview) VALUES (?,?,?,?,?,?,?,?)')
      .run(courseId, b.title, b.description, pos, youtubeId, b.durationSeconds ?? null, b.aspectRatio ?? 16 / 9, b.isPreview === 'true' ? 1 : 0);
    audit(req, 'lesson.upload', 'course', courseId, { lesson: b.title, youtubeId });
    // Google keeps uploads from unaudited API projects Private, which cannot play on the site: tell the admin
    res.status(201).json({ id: Number(info.lastInsertRowid), youtubeId, privacyStatus });
  } finally {
    fs.promises.unlink(req.file.path).catch(() => {});
  }
});

const imageUpload = multer({
  storage: multer.diskStorage({
    destination: config.uploadsDir,
    filename: (_req, f, cb) => cb(null, `${crypto.randomUUID()}${{ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[f.mimetype]}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, f, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(f.mimetype)),
});

r.post('/uploads/image', staff, imageUpload.single('image'), (req, res) => {
  if (!req.file) throw badRequest('Use a JPG, PNG or WebP image under 5 MB');
  // The browser-declared type can be faked: check the file's real signature and delete anything else
  const head = Buffer.alloc(12);
  const fd = fs.openSync(req.file.path, 'r');
  try { fs.readSync(fd, head, 0, 12, 0); } finally { fs.closeSync(fd); }
  const real = head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) || head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    || (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP');
  if (!real) { fs.unlinkSync(req.file.path); throw badRequest('That file is not a real JPG, PNG or WebP image'); }
  res.status(201).json({ url: `/uploads/${req.file.filename}` });
});

/* ---------------- YouTube channel connection (admin) ---------------- */

r.get('/youtube/status', staff, (_req, res) => res.json(youtubeStatus()));

/** Mounted at /api/admin/youtube so the Google redirect URI stays stable. */
export const youtubeAdminRouter = Router();
youtubeAdminRouter.use(requireRole('admin'));

youtubeAdminRouter.get('/connect', (req, res) => {
  if (!youtubeUploadConfigured()) throw badRequest('Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET on the server first');
  const state = crypto.randomBytes(16).toString('hex');
  res.cookie('yt_state', state, { httpOnly: true, sameSite: 'lax', secure: config.isProd, maxAge: 10 * 60_000, path: '/api/admin/youtube' });
  res.json({ url: youtubeAuthUrl(state) });
});

youtubeAdminRouter.get('/oauth/callback', async (req, res) => {
  const ok = req.query.state && req.query.state === req.cookies.yt_state;
  res.clearCookie('yt_state', { path: '/api/admin/youtube' });
  if (!ok || !req.query.code) return res.redirect('/studio/settings?youtube=error');
  try {
    await youtubeHandleCallback(String(req.query.code));
    audit(req, 'youtube.connect');
    res.redirect('/studio/settings?youtube=connected');
  } catch (e) {
    console.error('[youtube] connect failed', e.message);
    res.redirect('/studio/settings?youtube=error');
  }
});

youtubeAdminRouter.post('/disconnect', (req, res) => {
  youtubeDisconnect();
  audit(req, 'youtube.disconnect');
  res.json({ ok: true });
});

export default r;
