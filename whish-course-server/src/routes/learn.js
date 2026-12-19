import { Router } from 'express';
import { db } from '../db/index.js';
import { parse, z, idParam } from '../lib/validate.js';
import { requireAuth, isStaff } from '../lib/auth.js';
import { forbidden, notFound, unauthorized } from '../lib/errors.js';
import { canWatchCourse, COURSE_CARD_SQL, toCard } from './courses.js';

const r = Router();

/** Returns the playable video for a lesson — only to people allowed to watch it. */
r.get('/lessons/:id', (req, res) => {
  const id = parse(idParam, req.params.id);
  const l = db().prepare('SELECT l.*, c.status, c.id AS cid FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ?').get(id);
  if (!l || (l.status !== 'published' && !isStaff(req.user))) throw notFound('Lesson not found');
  if (!l.is_preview) {
    if (!req.user) throw unauthorized('Sign in to watch this lesson');
    if (!canWatchCourse(req.user, { id: l.cid })) throw forbidden('Get this course to unlock this lesson');
  }
  const p = req.user ? db().prepare('SELECT position_seconds, completed_at FROM lesson_progress WHERE user_id = ? AND lesson_id = ?').get(req.user.id, id) : null;
  res.set('Cache-Control', 'no-store');
  res.json({
    lesson: {
      id: l.id,
      title: l.title,
      description: l.description,
      youtubeId: l.youtube_id,
      aspectRatio: l.aspect_ratio,
      durationSeconds: l.duration_seconds,
      positionSeconds: p?.position_seconds || 0,
      completed: Boolean(p?.completed_at),
    },
  });
});

r.post('/lessons/:id/progress', requireAuth, (req, res) => {
  const id = parse(idParam, req.params.id);
  const body = parse(
    z.object({ positionSeconds: z.number().min(0).max(86400).optional(), completed: z.boolean().optional(), durationSeconds: z.number().min(0).max(86400).optional() }),
    req.body,
  );
  const l = db().prepare('SELECT course_id, duration_seconds FROM lessons WHERE id = ?').get(id);
  if (!l) throw notFound();
  if (!canWatchCourse(req.user, { id: l.course_id })) throw forbidden();
  db()
    .prepare(
      `INSERT INTO lesson_progress (user_id, lesson_id, position_seconds, completed_at, updated_at)
       VALUES (?, ?, ?, CASE WHEN ? THEN datetime('now') END, datetime('now'))
       ON CONFLICT(user_id, lesson_id) DO UPDATE SET
         position_seconds = excluded.position_seconds,
         completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at),
         updated_at = excluded.updated_at`,
    )
    .run(req.user.id, id, Math.floor(body.positionSeconds || 0), body.completed ? 1 : 0);
  // The YouTube player knows the true length: fill in a missing duration, or correct a wrong one
  // (e.g. a phone file whose metadata the browser misread at upload time)
  const real = Math.round(body.durationSeconds || 0);
  if (real > 0 && (!l.duration_seconds || Math.abs(l.duration_seconds - real) > 2))
    db().prepare('UPDATE lessons SET duration_seconds = ? WHERE id = ?').run(real, id);
  res.json({ ok: true });
});

/** "My learning": enrolled courses with progress, most recently watched first. */
r.get('/my-courses', requireAuth, (req, res) => {
  const rows = db()
    .prepare(
      `${COURSE_CARD_SQL} JOIN enrollments e ON e.course_id = c.id AND e.user_id = ?
       ORDER BY COALESCE((SELECT MAX(p.updated_at) FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id
                          WHERE l.course_id = c.id AND p.user_id = e.user_id), e.created_at) DESC`,
    )
    .all(req.user.id);
  const prog = db().prepare(
    `SELECT COUNT(p.completed_at) done,
            (SELECT l2.id FROM lessons l2 LEFT JOIN lesson_progress p2 ON p2.lesson_id = l2.id AND p2.user_id = ?
             WHERE l2.course_id = ? AND p2.completed_at IS NULL ORDER BY l2.position, l2.id LIMIT 1) next_lesson
     FROM lessons l LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.user_id = ? WHERE l.course_id = ?`,
  );
  res.json({
    courses: rows.map((c) => {
      const p = prog.get(req.user.id, c.id, req.user.id, c.id);
      return { ...toCard(c), completedLessons: p.done, nextLessonId: p.next_lesson };
    }),
  });
});

export default r;
