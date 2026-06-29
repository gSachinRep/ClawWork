import express from 'express';
import { nanoid } from 'nanoid';
import db from '../db.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { logAction } from '../utils/audit.js';

const router = express.Router();
router.use(requireAuth);

const ALLOWED_TYPES = new Set(['password', 'card', 'note', 'document']);

// All vault item bodies/content are opaque, end-to-end-encrypted blobs
// (AES-256-GCM, encrypted client-side). The server never sees plaintext.

router.get('/items', (req, res) => {
  const rows = db
    .prepare('SELECT id, type, encrypted_data, created_at, updated_at FROM vault_items WHERE user_id = ? ORDER BY updated_at DESC')
    .all(req.userId);

  res.json({
    items: rows.map((r) => ({
      id: r.id,
      type: r.type,
      encryptedData: r.encrypted_data,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
});

router.post('/items', (req, res) => {
  const { type, encryptedData } = req.body;
  if (!ALLOWED_TYPES.has(type) || typeof encryptedData !== 'string') {
    return res.status(400).json({ error: 'Invalid item payload' });
  }

  const id = nanoid();
  const now = Date.now();
  db.prepare(
    `INSERT INTO vault_items (id, user_id, type, encrypted_data, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, req.userId, type, encryptedData, now, now);

  logAction(req.userId, 'item_created', req, { itemId: id, type });

  res.status(201).json({ id, type, encryptedData, createdAt: now, updatedAt: now });
});

router.put('/items/:id', (req, res) => {
  const { encryptedData } = req.body;
  if (typeof encryptedData !== 'string') {
    return res.status(400).json({ error: 'Invalid item payload' });
  }

  const existing = db.prepare('SELECT id FROM vault_items WHERE id = ? AND user_id = ?').get(req.params.id, req.userId);
  if (!existing) {
    return res.status(404).json({ error: 'Item not found' });
  }

  const now = Date.now();
  db.prepare('UPDATE vault_items SET encrypted_data = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    encryptedData,
    now,
    req.params.id,
    req.userId
  );

  logAction(req.userId, 'item_updated', req, { itemId: req.params.id });

  res.json({ id: req.params.id, updatedAt: now });
});

router.delete('/items/:id', (req, res) => {
  const result = db.prepare('DELETE FROM vault_items WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Item not found' });
  }

  logAction(req.userId, 'item_deleted', req, { itemId: req.params.id });

  res.status(204).end();
});

export default router;
