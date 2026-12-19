import { db } from '../db/index.js';

export function audit(req, action, entity = null, entityId = null, meta = null) {
  db()
    .prepare('INSERT INTO audit_log (user_id, action, entity, entity_id, meta) VALUES (?,?,?,?,?)')
    .run(req.user?.id ?? null, action, entity, entityId, meta ? JSON.stringify(meta) : null);
}
