// src/routes/mailboxes.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../config/database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// GET /api/mailboxes - List all mailboxes
router.get('/', authenticate, (req, res) => {
  const db = getDB();
  const mailboxes = db.prepare(`
    SELECT mb.*,
      (SELECT COUNT(*) FROM messages m WHERE m.mailbox_id = mb.id AND m.is_deleted = 0) as total_count,
      (SELECT COUNT(*) FROM messages m WHERE m.mailbox_id = mb.id AND m.is_read = 0 AND m.is_deleted = 0) as unread_count
    FROM mailboxes mb
    WHERE mb.user_id = ?
    ORDER BY CASE mb.type
      WHEN 'inbox' THEN 1
      WHEN 'sent' THEN 2
      WHEN 'drafts' THEN 3
      WHEN 'starred' THEN 4
      WHEN 'archive' THEN 5
      WHEN 'spam' THEN 6
      WHEN 'trash' THEN 7
      ELSE 10
    END
  `).all(req.userId);

  res.json(mailboxes);
});

// POST /api/mailboxes - Create mailbox
router.post('/', authenticate, (req, res) => {
  const { name, parentId } = req.body;
  if (!name) return res.status(400).json({ error: 'Mailbox name required' });

  const db = getDB();
  const id = uuidv4();
  
  try {
    db.prepare('INSERT INTO mailboxes (id, user_id, name, parent_id) VALUES (?, ?, ?, ?)')
      .run(id, req.userId, name, parentId || null);
    
    res.status(201).json({ id, name, message: 'Mailbox created' });
  } catch (err) {
    if (err.message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Mailbox already exists' });
    }
    throw err;
  }
});

// DELETE /api/mailboxes/:id
router.delete('/:id', authenticate, (req, res) => {
  const db = getDB();
  const mb = db.prepare('SELECT * FROM mailboxes WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.userId);
  
  if (!mb) return res.status(404).json({ error: 'Mailbox not found' });
  
  const systemTypes = ['inbox', 'sent', 'drafts', 'trash', 'spam'];
  if (systemTypes.includes(mb.type)) {
    return res.status(400).json({ error: 'Cannot delete system mailbox' });
  }

  db.prepare('DELETE FROM mailboxes WHERE id = ?').run(req.params.id);
  res.json({ message: 'Mailbox deleted' });
});

module.exports = router;
