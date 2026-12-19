import { db } from '../db/index.js';

export const getSetting = (key) => db().prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value ?? null;
export const setSetting = (key, value) =>
  db()
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value);
export const deleteSetting = (key) => db().prepare('DELETE FROM settings WHERE key = ?').run(key);
