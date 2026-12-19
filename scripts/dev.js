// Starts API (port 5000) and website (port 5173) together. Ctrl+C stops both.
import { spawn } from 'node:child_process';

const run = (name, cwd, color) => {
  const p = spawn('npm', ['run', 'dev'], { cwd, shell: true });
  const tag = `\x1b[${color}m[${name}]\x1b[0m `;
  const out = (d) => process.stdout.write(d.toString().replace(/^(?=.)/gm, tag));
  p.stdout.on('data', out);
  p.stderr.on('data', out);
  return p;
};
const procs = [run('api', 'whish-course-server', 35), run('web', 'whish-course-frontend', 36)];
process.on('SIGINT', () => { procs.forEach((p) => p.kill()); process.exit(); });
