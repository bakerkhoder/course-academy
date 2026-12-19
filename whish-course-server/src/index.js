import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db/index.js';

db(); // open + migrate before accepting traffic
const server = createApp().listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}  (payments: ${config.whish.mode})`);
});
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${config.port} is already in use. Stop the other server or set PORT.` : e);
  process.exit(1);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => {
      db().close();
      process.exit(0);
    });
  });
}
