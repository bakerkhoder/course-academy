/**
 * SQLite via Node's built-in `node:sqlite` — no native modules to compile,
 * so the app installs and deploys anywhere Node 22.13+ runs.
 * A tiny wrapper adds `transaction()` and `pragma()` helpers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';
import { migrations } from './schema.js';

class Db {
  constructor(file) {
    this.raw = new DatabaseSync(file);
    this.depth = 0;
    this.cache = new Map();
  }
  prepare(sql) {
    let s = this.cache.get(sql);
    if (!s) {
      s = this.raw.prepare(sql);
      this.cache.set(sql, s);
    }
    return s;
  }
  exec(sql) {
    this.raw.exec(sql);
  }
  pragma(p, { simple } = {}) {
    const rows = this.raw.prepare(`PRAGMA ${p}`).all();
    return simple ? (rows[0] ? Object.values(rows[0])[0] : undefined) : rows;
  }
  /** Returns a function that runs `fn` atomically (nested calls use savepoints). */
  transaction(fn) {
    return (...args) => {
      const sp = `sp${this.depth}`;
      this.raw.exec(this.depth === 0 ? 'BEGIN IMMEDIATE' : `SAVEPOINT ${sp}`);
      this.depth++;
      try {
        const out = fn(...args);
        this.depth--;
        this.raw.exec(this.depth === 0 ? 'COMMIT' : `RELEASE ${sp}`);
        return out;
      } catch (e) {
        this.depth--;
        this.raw.exec(this.depth === 0 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
        throw e;
      }
    };
  }
  /** Consistent snapshot of the live database into a new file. */
  backup(file) {
    this.raw.prepare('VACUUM INTO ?').run(file);
  }
  close() {
    this.raw.close();
  }
}

export function openDatabase(file = config.dbFile) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Db(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  migrate(db);
  return db;
}

function migrate(db) {
  const current = db.pragma('user_version', { simple: true });
  for (let v = current; v < migrations.length; v++) {
    db.transaction(() => {
      db.exec(migrations[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    })();
  }
}

let instance;
export function db() {
  if (!instance) instance = openDatabase();
  return instance;
}
export function setDb(d) {
  instance = d;
}
