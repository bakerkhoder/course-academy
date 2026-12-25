// Lists English texts that have no Arabic translation yet.
// Usage: npm run i18n:check   (exit code 1 when something is missing)
//
// 1. Every literal t('…') call in the website code must have a key in src/i18n/ar/*.js
// 2. Every fixed error message the server can send must be translatable by tServer()
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const web = path.join(root, 'whish-course-frontend/src');
const server = path.join(root, 'whish-course-server/src');
const { default: ar } = await import(pathToFileURL(path.join(web, 'i18n/ar/index.js')).href);

const walk = (dir, ext) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? walk(path.join(dir, d.name), ext) : ext.test(d.name) ? [path.join(dir, d.name)] : []);
const unescape = (s) => s.replace(/\\(['"`\\])/g, '$1').replace(/\\n/g, '\n');

// ---- website ----
const used = new Map();
for (const file of walk(web, /\.(jsx?|tsx?)$/)) {
  if (file.includes(`${path.sep}i18n${path.sep}`) || file.endsWith('i18n.js')) continue;
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g)) used.set(unescape(m[2]), path.relative(root, file));
  for (const m of src.matchAll(/\bt\(\s*`((?:\\.|[^`\\$])*)`/g)) used.set(unescape(m[1]), path.relative(root, file));
}
const missingWeb = [...used].filter(([k]) => ar[k] == null);

// ---- server messages ----
// Patterns: keys with {placeholders} match messages built with ${…}
const patterns = Object.keys(ar).filter((k) => k.includes('{')).map((k) =>
  new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, '(.+?)')}$`));
const covered = (msg) => ar[msg] != null || patterns.some((re) => re.test(msg));
const serverMsgs = new Map();
const helper = /\b(?:badRequest|unauthorized|forbidden|notFound|conflict|tooMany)\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1|new HttpError\(\s*\d+\s*,\s*(['"`])((?:\\.|(?!\3)[^\\])*)\3|\.(?:min|max|regex|email|url)\([^'"`)]*?,\s*(['"])((?:\\.|(?!\5)[^\\])*)\5|message:\s*\{\s*error:\s*(['"])((?:\\.|(?!\7)[^\\])*)\7|error:\s*(['"])((?:\\.|(?!\9)[^\\])*)\9/g;
for (const file of walk(server, /\.js$/)) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(helper)) {
    let msg = unescape(m[2] ?? m[4] ?? m[6] ?? m[8] ?? m[10]);
    // Template literals: turn ${expr} into a sample value so patterns can match
    msg = msg.replace(/\$\{[^}]+\}/g, 'X');
    if (msg && /[a-z]/i.test(msg)) serverMsgs.set(msg, path.relative(root, file));
  }
}
const missingServer = [...serverMsgs].filter(([k]) => !covered(k));

const report = (title, list) => {
  if (!list.length) return console.log(`✓ ${title}: all translated`);
  console.log(`✗ ${title}: ${list.length} missing`);
  for (const [k, f] of list) console.log(`   ${JSON.stringify(k)}   (${f})`);
};
report(`Website texts (${used.size})`, missingWeb);
report(`Server messages (${serverMsgs.size})`, missingServer);
process.exit(missingWeb.length + missingServer.length ? 1 : 0);
