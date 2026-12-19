// Usage: npm run create-admin -- you@example.com "Your Name" "a-strong-password"
import { db } from '../db/index.js';
import { hashPassword } from '../lib/auth.js';

const [email, name, password] = process.argv.slice(2);
if (!email || !name || !password || password.length < 10) {
  console.error('Usage: npm run create-admin -- <email> "<name>" "<password (10+ chars)>"');
  process.exit(1);
}
const hash = await hashPassword(password);
db()
  .prepare(
    `INSERT INTO users (email, name, password_hash, role) VALUES (?,?,?,'admin')
     ON CONFLICT(email) DO UPDATE SET role='admin', password_hash=excluded.password_hash, is_active=1, token_version=token_version+1`,
  )
  .run(email.toLowerCase(), name, hash);
console.log(`Admin ready: ${email}`);
