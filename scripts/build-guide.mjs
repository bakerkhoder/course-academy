// Re-renders docs/guide.html → docs/User-Guide.pdf using your installed Google Chrome.
// Usage: node scripts/build-guide.mjs   (edit guide.html / replace screenshots first)
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-chrome-'));
const b = await launch({ userDir: profile, port: 9399 });
await b.goto(pathToFileURL(path.join(root, 'docs', 'guide.html')).href, 2500);
await b.pdf(path.join(root, 'docs', 'User-Guide.pdf'), {
  displayHeaderFooter: true,
  headerTemplate: '<span></span>',
  footerTemplate: '<div style="width:100%;font:8px Segoe UI,sans-serif;color:#868ba0;padding:0 15mm;display:flex;justify-content:space-between"><span>Academy: user guide</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
});
await b.close();
console.log('docs/User-Guide.pdf written');
