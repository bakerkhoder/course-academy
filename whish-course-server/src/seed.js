/**
 * Demo data for local development and screenshots.
 *   npm run seed            → only if the database is empty
 *   npm run seed -- --reset → wipe and reseed (never allowed in production)
 */
import fs from 'node:fs';
import { config } from './config.js';
import { db } from './db/index.js';
import { hashPassword } from './lib/auth.js';
import { generateAccessCode } from './lib/crypto.js';

if (config.isProd) {
  console.error('Refusing to seed demo data in production.');
  process.exit(1);
}
if (process.argv.includes('--reset')) {
  for (const f of [config.dbFile, `${config.dbFile}-wal`, `${config.dbFile}-shm`]) fs.rmSync(f, { force: true });
}
const d = db();
if (d.prepare('SELECT COUNT(*) n FROM users').get().n > 0) {
  console.log('Database already has data. Use `npm run seed -- --reset` to start over.');
  process.exit(0);
}

// Deterministic pseudo-random so screenshots are stable
let seed = 42;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (a) => a[Math.floor(rand() * a.length)];
const ago = (days, extraHours = 0) => new Date(Date.now() - days * 86400_000 - extraHours * 3600_000).toISOString().replace('T', ' ').slice(0, 19);

const insUser = d.prepare('INSERT INTO users (email, name, phone, password_hash, role, created_at, last_login_at) VALUES (?,?,?,?,?,?,?)');
const mkUser = async (email, name, role, pw, created) =>
  Number(insUser.run(email, name, `+961 ${70 + Math.floor(rand() * 9)} ${100000 + Math.floor(rand() * 899999)}`, await hashPassword(pw), role, created, created).lastInsertRowid);

const admin = await mkUser('admin@demo.local', 'Site Admin', 'admin', 'Admin12345!', ago(120));
const coach = await mkUser('coach@demo.local', 'Rami Haddad', 'employee', 'Coach12345!', ago(110));
const student = await mkUser('student@demo.local', 'Lea Mansour', 'customer', 'Student12345!', ago(45));

const courses = [
  {
    title: 'Smartphone Filmmaking Masterclass', subtitle: 'Shoot cinematic video with the phone already in your pocket', category: 'Video', level: 'Beginner', price: 25, by: admin, status: 'published', age: 100,
    description: 'Learn framing, light, sound and editing using only your phone.\n\nBy the end you will plan, shoot and cut a complete short film — and know how to make it look professional on every screen.',
    lessons: [
      ['Welcome & what you will build', 'aqz-KE-bpKQ', 634, true],
      ['Framing and composition', 'YE7VzlLtp-4', 597, false],
      ['Telling a story in 2 minutes', 'Z4C82eyhwgU', 146, false],
      ['Editing rhythm and pacing', 'SkVqJ1SGeL0', 150, false],
    ],
  },
  {
    title: '3D Animation Fundamentals', subtitle: 'From blocking to final render, the studio workflow', category: '3D & Animation', level: 'Intermediate', price: 40, by: coach, status: 'published', age: 80,
    description: 'A practical tour of how animated short films are made: story, layout, animation, lighting and rendering.\n\nEach lesson breaks down a real open-movie production.',
    lessons: [
      ['The animation pipeline', 'WhWc3b3KhnY', 464, true],
      ['Character appeal & timing', 'PVGeM40dABA', 184, false],
      ['Action and camera energy', 'UXqq0ZvbOnk', 233, false],
      ['Lighting for mood', 'mN0zPOpADL4', 231, false],
    ],
  },
  {
    title: 'Visual Storytelling for Beginners', subtitle: 'A free starter course on emotion, pacing and story', category: 'Storytelling', level: 'All levels', price: 0, by: admin, status: 'published', age: 60,
    description: 'Free introduction to how images tell stories. A great first course to try the platform.',
    lessons: [
      ['Emotion on screen', 'eRsGyueVLvQ', 888, true],
      ['Building a world', 'R6MlUcmOul8', 734, false],
    ],
  },
  {
    title: 'VFX & Compositing Essentials', subtitle: 'Blend live action and CG convincingly', category: 'Video', level: 'Advanced', price: 35, by: coach, status: 'review', age: 5,
    description: 'Tracking, keying and compositing techniques used in real productions.',
    lessons: [['Breaking down a VFX shot', 'R6MlUcmOul8', 734, true]],
  },
];

const insCourse = d.prepare(
  `INSERT INTO courses (slug, title, subtitle, description, category, level, price_cents, status, created_by, created_at, updated_at, published_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
);
const insLesson = d.prepare('INSERT INTO lessons (course_id, title, description, position, youtube_id, duration_seconds, aspect_ratio, is_preview) VALUES (?,?,?,?,?,?,?,?)');
for (const c of courses) {
  const slug = c.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
  c.id = Number(insCourse.run(slug, c.title, c.subtitle, c.description, c.category, c.level, c.price * 100, c.status, c.by, ago(c.age), ago(c.age), c.status === 'published' ? ago(c.age) : null).lastInsertRowid);
  c.lessonIds = c.lessons.map(([t, yt, dur, prev], i) => Number(insLesson.run(c.id, t, '', i + 1, yt, dur, 16 / 9, prev ? 1 : 0).lastInsertRowid));
}

const first = ['Maya', 'Karim', 'Nour', 'Hadi', 'Sara', 'Ali', 'Yara', 'Omar', 'Rita', 'Jad', 'Lara', 'Fadi', 'Tala', 'Ziad', 'Dana', 'Elie', 'Rana', 'Sami', 'Joelle', 'Bilal'];
const last = ['Khoury', 'Haddad', 'Saad', 'Nassar', 'Fares', 'Aoun', 'Hamdan', 'Rizk', 'Salem', 'Kanaan'];
const customers = [student];
for (let i = 0; i < 46; i++) {
  const n = `${pick(first)} ${pick(last)}`;
  customers.push(await mkUser(`${n.toLowerCase().replace(' ', '.')}${i}@example.com`, n, 'customer', 'Customer12345!', ago(Math.floor(rand() * 88) + 1, rand() * 20)));
}

const insPay = d.prepare('INSERT INTO payments (external_id, user_id, course_id, amount_cents, currency, provider, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)');
const insCode = d.prepare('INSERT INTO access_codes (code, course_id, note, amount_cents, created_by, created_at, redeemed_by, redeemed_at) VALUES (?,?,?,?,?,?,?,?)');
const insEnr = d.prepare('INSERT OR IGNORE INTO enrollments (user_id, course_id, source, payment_id, code_id, created_at) VALUES (?,?,?,?,?,?)');
const insProg = d.prepare('INSERT OR REPLACE INTO lesson_progress (user_id, lesson_id, position_seconds, completed_at, updated_at) VALUES (?,?,?,?,?)');
const insView = d.prepare('INSERT OR IGNORE INTO course_views (course_id, visitor, day) VALUES (?,?,?)');
const insRev = d.prepare('INSERT OR IGNORE INTO reviews (user_id, course_id, rating, comment, created_at) VALUES (?,?,?,?,?)');
const comments = ['Clear and practical, loved it.', 'Exactly what I needed to get started.', 'Great pacing and examples.', 'Very well explained!', 'Would love a follow-up course.', ''];

let ext = 1700000000000;
const published = courses.filter((c) => c.status === 'published');
d.transaction(() => {
  for (const uid of customers) {
    const picks = published.filter(() => rand() < 0.5);
    for (const c of picks) {
      const day = Math.floor(rand() * 58) + 1;
      const when = ago(day, rand() * 12);
      // ~3 page views per enrollment for realistic conversion
      for (let v = 0; v < 3; v++) insView.run(c.id, `a${uid}-${v}`, ago(day + v).slice(0, 10));
      let source = 'free', payId = null, codeId = null;
      if (c.price > 0) {
        if (rand() < 0.65) {
          source = 'payment';
          payId = Number(insPay.run(String(ext++), uid, c.id, c.price * 100, 'USD', 'whish-sandbox', 'success', when, when).lastInsertRowid);
        } else {
          source = 'code';
          codeId = Number(insCode.run(generateAccessCode(), c.id, 'Paid by Whish transfer', c.price * 100, admin, when, uid, when).lastInsertRowid);
        }
      }
      insEnr.run(uid, c.id, source, payId, codeId, when);
      const watched = Math.floor(rand() * (c.lessonIds.length + 1));
      c.lessonIds.slice(0, watched).forEach((lid, i) => insProg.run(uid, lid, 60, ago(Math.max(day - i - 1, 0)), ago(Math.max(day - i - 1, 0))));
      if (watched >= 2 && rand() < 0.6) insRev.run(uid, c.id, rand() < 0.75 ? 5 : 4, pick(comments), ago(Math.max(day - 2, 0)));
    }
    // window shoppers
    for (const c of published) if (rand() < 0.4) insView.run(c.id, `w${uid}`, ago(Math.floor(rand() * 60)).slice(0, 10));
  }
  // some failed / abandoned checkouts
  for (let i = 0; i < 6; i++) insPay.run(String(ext++), pick(customers), published[i % 2].id, published[i % 2].price * 100, 'USD', 'whish-sandbox', i < 4 ? 'failed' : 'pending', ago(i * 3 + 1), ago(i * 3 + 1));
  // unused codes ready to be sent
  for (let i = 0; i < 3; i++) d.prepare('INSERT INTO access_codes (code, course_id, note, amount_cents, created_by) VALUES (?,?,?,?,?)').run(generateAccessCode(), published[0].id, 'Batch for Instagram promo', 2500, admin);
  d.prepare("INSERT INTO audit_log (user_id, action, entity, entity_id, meta, created_at) VALUES (?, 'course.review', 'course', ?, ?, ?)").run(coach, courses[3].id, JSON.stringify({ title: courses[3].title }), ago(5));
})();

// Make sure the demo student has something to "continue"
const sEnr = d.prepare('SELECT COUNT(*) n FROM enrollments WHERE user_id = ?').get(student).n;
if (!sEnr) insEnr.run(student, published[0].id, 'payment', null, null, ago(10));

console.log(`Seeded ${customers.length} customers, ${courses.length} courses.
  admin    admin@demo.local    / Admin12345!
  employee coach@demo.local    / Coach12345!
  customer student@demo.local  / Student12345!`);
