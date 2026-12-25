// Removes ALL users, courses, lessons, payments, codes, reviews and statistics so the site starts empty.
// Keeps: settings (the YouTube channel connection). Videos on YouTube itself are not touched.
// A backup is written first, so this can be undone by restoring that file.
//
// Usage: npm run clear-data -- --yes
//        then: npm run create-admin -- you@example.com "Your Name" "a-strong-password"
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db } from '../db/index.js';

if (!process.argv.includes('--yes')) {
  console.error('This deletes every user, course, payment, code and review (settings are kept).');
  console.error('Run again with --yes to confirm:  npm run clear-data -- --yes');
  process.exit(1);
}

const backups = path.join(config.dataDir, 'backups');
fs.mkdirSync(backups, { recursive: true });
const file = path.join(backups, `before-clear-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.db`);
db().backup(file);
console.log(`Backup written: ${file}`);

// Children before parents, so foreign keys are never violated
const tables = ['enrollments', 'lesson_progress', 'reviews', 'course_views', 'access_codes', 'payments', 'lessons', 'courses', 'audit_log', 'users'];
db().transaction(() => {
  for (const t of tables) console.log(`${t.padEnd(16)} ${db().prepare(`DELETE FROM ${t}`).run().changes} rows removed`);
})();
db().exec('VACUUM');

// Uploaded cover images belonged to the removed courses
const uploads = config.uploadsDir;
if (fs.existsSync(uploads)) {
  for (const f of fs.readdirSync(uploads)) fs.rmSync(path.join(uploads, f), { recursive: true, force: true });
}

console.log('\nDone. The site is empty. Create your admin account next:');
console.log('  npm run create-admin -- you@example.com "Your Name" "a-strong-password"');
