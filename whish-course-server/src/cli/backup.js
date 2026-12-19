// Consistent online backup of the SQLite database (safe while the app is running).
// Usage: npm run backup  → data/backups/app-YYYY-MM-DD-HHmm.db (keeps the newest 30)
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db } from '../db/index.js';

const dir = path.join(config.dataDir, 'backups');
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
const file = path.join(dir, `app-${stamp}.db`);
db().backup(file);
const old = fs.readdirSync(dir).filter((f) => f.endsWith('.db')).sort().slice(0, -30);
old.forEach((f) => fs.unlinkSync(path.join(dir, f)));
console.log(`Backup written: ${file}`);
