import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'course-test-'));
process.env.NODE_ENV = 'test';
process.env.DATA_DIR = tmp;
process.env.DB_FILE = ':memory:';
process.env.WHISH_MODE = 'mock';
process.env.JWT_SECRET = 'test-secret';

const { createApp } = await import('../src/app.js');
const { db } = await import('../src/db/index.js');
const { hashPassword } = await import('../src/lib/auth.js');

let server, base;
before(async () => {
  server = createApp().listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  const ins = db().prepare('INSERT INTO users (email, name, password_hash, role) VALUES (?,?,?,?)');
  ins.run('admin@t.local', 'Admin', await hashPassword('Admin12345!'), 'admin');
  ins.run('emp@t.local', 'Emp', await hashPassword('Emp1234567!'), 'employee');
});
after(() => server.close());

/** Minimal cookie-keeping client */
function client() {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const json = await res.json().catch(() => null);
    return { status: res.status, body: json };
  };
}

const admin = client();
const emp = client();
const alice = client();
const bob = client();
let courseId, lessonPreview, lessonLocked, slug;

test('login and roles', async () => {
  assert.equal((await admin('POST', '/api/auth/login', { email: 'admin@t.local', password: 'Admin12345!' })).status, 200);
  assert.equal((await emp('POST', '/api/auth/login', { email: 'emp@t.local', password: 'Emp1234567!' })).status, 200);
  assert.equal((await alice('POST', '/api/auth/register', { name: 'Alice', email: 'alice@t.local', password: 'password123' })).status, 201);
  assert.equal((await bob('POST', '/api/auth/register', { name: 'Bob', email: 'bob@t.local', password: 'password123' })).status, 201);
  assert.equal((await client()('POST', '/api/auth/login', { email: 'alice@t.local', password: 'wrong-pass' })).status, 401);
  assert.equal((await alice('GET', '/api/admin/users')).status, 403);
  assert.equal((await alice('GET', '/api/studio/courses')).status, 403);
  assert.equal((await emp('GET', '/api/admin/users')).status, 403);
});

test('employee drafts, cannot publish; admin publishes', async () => {
  const c = await emp('POST', '/api/studio/courses', { title: 'Test Course', price: 20 });
  assert.equal(c.status, 201);
  courseId = c.body.id;
  const l1 = await emp('POST', `/api/studio/courses/${courseId}/lessons`, { title: 'Intro', youtubeUrl: 'https://youtu.be/aqz-KE-bpKQ', isPreview: true, aspectRatio: 1.7778, durationSeconds: 60 });
  const l2 = await emp('POST', `/api/studio/courses/${courseId}/lessons`, { title: 'Secret', youtubeUrl: 'https://www.youtube.com/shorts/eRsGyueVLvQ', aspectRatio: 0.5625, durationSeconds: 60 });
  assert.equal(l1.status, 201);
  assert.equal(l2.status, 201);
  lessonPreview = l1.body.id;
  lessonLocked = l2.body.id;
  const course = { title: 'Test Course', price: 20, status: 'published' };
  assert.equal((await emp('PUT', `/api/studio/courses/${courseId}`, course)).status, 403);
  assert.equal((await admin('PUT', `/api/studio/courses/${courseId}`, course)).status, 200);
  slug = (await admin('GET', `/api/studio/courses/${courseId}`)).body.course.slug;
});

test('locked lessons never leak the video id', async () => {
  const d = await alice('GET', `/api/courses/${slug}`);
  assert.equal(d.status, 200);
  assert.equal(JSON.stringify(d.body).includes('eRsGyueVLvQ'), false);
  assert.equal((await alice('GET', `/api/learn/lessons/${lessonPreview}`)).status, 200);
  assert.equal((await alice('GET', `/api/learn/lessons/${lessonLocked}`)).status, 403);
  assert.equal((await client()('GET', `/api/learn/lessons/${lessonLocked}`)).status, 401);
});

test('Whish checkout (mock) unlocks only after server-side verification', async () => {
  const co = await alice('POST', '/api/payments/checkout', { courseId });
  assert.equal(co.status, 200);
  const { externalId } = co.body;
  assert.equal((await alice('GET', `/api/payments/${externalId}/status`)).body.status, 'pending');
  assert.equal((await alice('GET', `/api/learn/lessons/${lessonLocked}`)).status, 403);
  // someone else cannot poll or approve it
  assert.equal((await bob('GET', `/api/payments/${externalId}/status`)).status, 404);
  assert.equal((await bob('POST', `/api/payments/mock/${externalId}`, { result: 'success' })).status, 404);
  await alice('POST', `/api/payments/mock/${externalId}`, { result: 'success' });
  assert.equal((await alice('GET', `/api/payments/${externalId}/status`)).body.status, 'success');
  const lesson = await alice('GET', `/api/learn/lessons/${lessonLocked}`);
  assert.equal(lesson.status, 200);
  assert.equal(lesson.body.lesson.aspectRatio, 0.5625);
  assert.equal((await alice('POST', '/api/payments/checkout', { courseId })).status, 409);
});

test('access codes work exactly once', async () => {
  const g = await admin('POST', '/api/admin/codes', { courseId, count: 1, note: 'Bob paid by transfer' });
  assert.equal(g.status, 201);
  const code = g.body.codes[0];
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal((await bob('POST', '/api/codes/redeem', { code: code.toLowerCase().replace(/-/g, ' ') })).status, 200);
  assert.equal((await bob('GET', `/api/learn/lessons/${lessonLocked}`)).status, 200);
  const carol = client();
  await carol('POST', '/api/auth/register', { name: 'Carol', email: 'carol@t.local', password: 'password123' });
  const again = await carol('POST', '/api/codes/redeem', { code });
  assert.equal(again.status, 400);
  assert.match(again.body.error, /already been used/);
});

test('progress, reviews and analytics', async () => {
  assert.equal((await alice('POST', `/api/learn/lessons/${lessonLocked}/progress`, { positionSeconds: 30, completed: true })).status, 200);
  assert.equal((await alice('POST', `/api/courses/${courseId}/reviews`, { rating: 5, comment: 'Great' })).status, 200);
  const my = await alice('GET', '/api/learn/my-courses');
  assert.equal(my.body.courses[0].completedLessons, 1);
  const a = await admin('GET', '/api/admin/analytics?days=30');
  assert.equal(a.status, 200);
  assert.equal(a.body.kpis.revenue.value, 40);
  assert.equal(a.body.kpis.enrollments.value, 2);
  assert.equal(a.body.series.length, 30);
  const f = await admin('GET', `/api/admin/analytics/courses/${courseId}/funnel`);
  assert.equal(f.body.lessons[1].completed, 1);
});

test('staff can add reviews on behalf of people; customer reviews are delete-only', async () => {
  const add = await admin('POST', `/api/studio/courses/${courseId}/reviews`, { authorName: 'Rami K.', rating: 4, comment: 'Sent by WhatsApp', date: '2026-11-02' });
  assert.equal(add.status, 201);
  assert.equal((await admin('POST', `/api/studio/courses/${courseId}/reviews`, { authorName: '', rating: 9 })).status, 400);
  assert.equal((await alice('POST', `/api/studio/courses/${courseId}/reviews`, { authorName: 'Fake', rating: 5 })).status, 403);
  const pub = await bob('GET', `/api/courses/${slug}`);
  const mine = pub.body.reviews.find((r) => r.name === 'Rami K.');
  assert.equal(mine.rating, 4);
  assert.ok(mine.createdAt.startsWith('2026-11-02'));
  assert.equal(pub.body.course.reviewCount, 2);
  const list = await admin('GET', `/api/studio/courses/${courseId}/reviews`);
  const cust = list.body.reviews.find((r) => r.source === 'customer');
  assert.equal(cust.name, 'Alice');
  assert.equal((await admin('PUT', `/api/studio/reviews/${cust.id}`, { authorName: 'X', rating: 1 })).status, 403);
  assert.equal((await admin('PUT', `/api/studio/reviews/${add.body.id}`, { authorName: 'Rami Khalil', rating: 5, comment: 'Edited' })).status, 200);
  assert.equal((await admin('DELETE', `/api/studio/reviews/${add.body.id}`)).status, 200);
  assert.equal((await bob('GET', `/api/courses/${slug}`)).body.reviews.length, 1);
});

test('an account locks after repeated wrong passwords, even from many IPs', async () => {
  const c = client();
  assert.equal((await c('POST', '/api/auth/register', { name: 'Lock', email: 'lock@t.local', password: 'password123' })).status, 201);
  let last;
  for (let i = 0; i < 8; i++) last = await client()('POST', '/api/auth/login', { email: 'lock@t.local', password: 'wrong-' + i });
  assert.ok([401, 429].includes(last.status));
  const locked = await client()('POST', '/api/auth/login', { email: 'lock@t.local', password: 'password123' });
  assert.equal(locked.status, 429);
});

test('image uploads must really be images', async () => {
  const cookieRes = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@t.local', password: 'Admin12345!' }) });
  const cookie = cookieRes.headers.get('set-cookie').split(';')[0];
  const send = async (bytes) => {
    const fd = new FormData();
    fd.append('image', new Blob([bytes], { type: 'image/png' }), 'x.png');
    return (await fetch(base + '/api/studio/uploads/image', { method: 'POST', headers: { Cookie: cookie }, body: fd })).status;
  };
  assert.equal(await send(new TextEncoder().encode('<script>alert(1)</script>')), 400);
  assert.equal(await send(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), 201);
});

test('deactivated users are signed out immediately', async () => {
  const users = (await admin('GET', '/api/admin/users?q=bob')).body.users;
  await admin('PATCH', `/api/admin/users/${users[0].id}`, { isActive: false });
  assert.equal((await bob('GET', '/api/auth/me')).body.user, null);
});

test('cross-site POSTs are blocked', async () => {
  const res = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Origin: 'https://evil.example' } });
  assert.equal(res.status, 403);
});

test('courses with students cannot be deleted', async () => {
  assert.equal((await admin('DELETE', `/api/studio/courses/${courseId}`)).status, 400);
});

test('admin password reset issues a working temporary password', async () => {
  const users = (await admin('GET', '/api/admin/users?q=alice')).body.users;
  const r = await admin('POST', `/api/admin/users/${users[0].id}/reset-password`);
  assert.equal(r.status, 200);
  assert.equal((await alice('GET', '/api/auth/me')).body.user, null); // old session revoked
  assert.equal((await client()('POST', '/api/auth/login', { email: 'alice@t.local', password: r.body.password })).status, 200);
  assert.equal((await emp('POST', `/api/admin/users/${users[0].id}/reset-password`)).status, 403);
});
