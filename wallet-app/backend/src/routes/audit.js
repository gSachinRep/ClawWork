import express from 'express';
import db from '../db.js';
import { requireAuth } from '../middleware/requireAuth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', (req, res) => {
  const rows = db
    .prepare('SELECT id, action, metadata, ip, user_agent, created_at FROM audit_log WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(req.userId);

  res.json({
    events: rows.map((r) => ({
      id: r.id,
      action: r.action,
      metadata: r.metadata ? JSON.parse(r.metadata) : {},
      ip: r.ip,
      userAgent: r.user_agent,
      createdAt: r.created_at,
    })),
  });
});

export default router;
