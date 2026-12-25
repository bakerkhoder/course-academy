import common from './common.js';
import publicPages from './public.js';
import account from './account.js';
import studio from './studio.js';
import studio2 from './studio2.js';
import server from './server.js';

// Later files win on duplicate keys; duplicates should carry the same translation anyway
export default { ...server, ...studio2, ...studio, ...account, ...publicPages, ...common };
