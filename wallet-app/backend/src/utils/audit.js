import { nanoid } from 'nanoid';
import db from '../db.js';

export function logAction(userId, action, req, metadata = {}) {
  db.prepare(
    `INSERT INTO audit_log (id, user_id, action, metadata, ip, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    nanoid(),
    userId,
    action,
    JSON.stringify(metadata),
    req?.ip || null,
    req?.headers?.['user-agent'] || null,
    Date.now()
  );
}
