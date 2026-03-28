// src/routes/messages.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../config/database');
const { authenticate } = require('../middleware/auth');
const { sendEmail } = require('../services/emailService');

const router = express.Router();

// GET /api/messages - List messages in a mailbox
router.get('/', authenticate, (req, res) => {
  const { mailbox = 'INBOX', page = 1, limit = 50, search, unread, starred } = req.query;
  const db = getDB();
  const offset = (parseInt(page) - 1) * parseInt(limit);

  // Get mailbox id
  const mb = db.prepare('SELECT * FROM mailboxes WHERE user_id = ? AND name = ?')
    .get(req.userId, mailbox);
  
  if (!mb) return res.status(404).json({ error: 'Mailbox not found' });

  let query = `
    SELECT m.*, 
           (SELECT COUNT(*) FROM attachments a WHERE a.message_id = m.id) as attachment_count
    FROM messages m
    WHERE m.mailbox_id = ? AND m.user_id = ? AND m.is_deleted = 0
  `;
  const params = [mb.id, req.userId];

  if (search) {
    query += ` AND (m.subject LIKE ? OR m.from_address LIKE ? OR m.from_name LIKE ? OR m.body_text LIKE ?)`;
    const s = `%${search}%`;
    params.push(s, s, s, s);
  }

  if (unread === 'true') {
    query += ` AND m.is_read = 0`;
  }

  if (starred === 'true') {
    query += ` AND m.is_starred = 1`;
  }

  // Count total
  const countQuery = query.replace(/SELECT m\.\*.*?FROM messages m/s, 'SELECT COUNT(*) as total FROM messages m');
  const { total } = db.prepare(countQuery).get(...params);

  query += ` ORDER BY m.received_at DESC LIMIT ? OFFSET ?`;
  params.push(parseInt(limit), offset);

  const messages = db.prepare(query).all(...params).map(m => ({
    ...m,
    to_addresses: JSON.parse(m.to_addresses || '[]'),
    cc_addresses: JSON.parse(m.cc_addresses || '[]'),
    bcc_addresses: JSON.parse(m.bcc_addresses || '[]'),
    flags: JSON.parse(m.flags || '[]'),
    labels: JSON.parse(m.labels || '[]'),
  }));

  res.json({
    messages,
    pagination: {
      total,
      page: parseInt(page),
      limit: parseInt(limit),
      pages: Math.ceil(total / parseInt(limit))
    },
    mailbox: mb
  });
});

// GET /api/messages/:id - Get single message
router.get('/:id', authenticate, (req, res) => {
  const db = getDB();
  const message = db.prepare(`
    SELECT m.* FROM messages m
    WHERE m.id = ? AND m.user_id = ?
  `).get(req.params.id, req.userId);

  if (!message) return res.status(404).json({ error: 'Message not found' });

  // Mark as read
  if (!message.is_read) {
    db.prepare('UPDATE messages SET is_read = 1 WHERE id = ?').run(message.id);
  }

  const attachments = db.prepare('SELECT * FROM attachments WHERE message_id = ?').all(message.id);

  res.json({
    ...message,
    to_addresses: JSON.parse(message.to_addresses || '[]'),
    cc_addresses: JSON.parse(message.cc_addresses || '[]'),
    bcc_addresses: JSON.parse(message.bcc_addresses || '[]'),
    flags: JSON.parse(message.flags || '[]'),
    labels: JSON.parse(message.labels || '[]'),
    attachments
  });
});

// POST /api/messages/send - Send an email
router.post('/send', authenticate, async (req, res) => {
  try {
    const { to, cc, bcc, subject, bodyText, bodyHtml, replyTo, inReplyTo, isDraft } = req.body;

    if (!to || !Array.isArray(to) || to.length === 0) {
      return res.status(400).json({ error: 'At least one recipient required' });
    }

    if (!subject && !bodyText && !bodyHtml) {
      return res.status(400).json({ error: 'Message must have subject or body' });
    }

    const db = getDB();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);
    
    // Get sent mailbox
    const sentMailbox = db.prepare("SELECT * FROM mailboxes WHERE user_id = ? AND type = 'sent'")
      .get(req.userId);
    const draftsMailbox = db.prepare("SELECT * FROM mailboxes WHERE user_id = ? AND type = 'drafts'")
      .get(req.userId);

    const messageId = uuidv4();
    const emailMessageId = `<${messageId}@${process.env.MAIL_DOMAIN || 'mailwave.local'}>`;
    const threadId = inReplyTo ? 
      (db.prepare('SELECT thread_id FROM messages WHERE message_id = ?').get(inReplyTo)?.thread_id || messageId) 
      : messageId;

    const targetMailbox = isDraft ? draftsMailbox : sentMailbox;

    // Save to database
    db.prepare(`
      INSERT INTO messages (
        id, mailbox_id, user_id, message_id, in_reply_to, thread_id,
        from_address, from_name, to_addresses, cc_addresses, bcc_addresses,
        reply_to, subject, body_text, body_html, is_read, is_draft, sent_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, datetime('now'))
    `).run(
      messageId, targetMailbox.id, req.userId, emailMessageId,
      inReplyTo || null, threadId,
      user.email, user.display_name || user.username,
      JSON.stringify(to), JSON.stringify(cc || []), JSON.stringify(bcc || []),
      replyTo || null, subject || '(no subject)',
      bodyText || '', bodyHtml || '',
      isDraft ? 1 : 0
    );

    if (!isDraft) {
      // Send the email
      const sendResult = await sendEmail({
        from: { name: user.display_name || user.username, address: user.email },
        to,
        cc: cc || [],
        bcc: bcc || [],
        subject: subject || '(no subject)',
        text: bodyText || '',
        html: bodyHtml || '',
        messageId: emailMessageId,
        inReplyTo: inReplyTo || undefined,
      });

      // Update with delivery status
      db.prepare('UPDATE messages SET flags = ? WHERE id = ?')
        .run(JSON.stringify(['\\Seen']), messageId);
    }

    res.status(201).json({
      message: isDraft ? 'Draft saved' : 'Email sent successfully',
      id: messageId,
      messageId: emailMessageId
    });
  } catch (err) {
    console.error('Send email error:', err);
    res.status(500).json({ error: 'Failed to send email', details: err.message });
  }
});

// PATCH /api/messages/:id - Update message flags
router.patch('/:id', authenticate, (req, res) => {
  const { is_read, is_starred, is_deleted, mailbox, labels } = req.body;
  const db = getDB();

  const message = db.prepare('SELECT * FROM messages WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.userId);
  
  if (!message) return res.status(404).json({ error: 'Message not found' });

  const updates = [];
  const params = [];

  if (is_read !== undefined) { updates.push('is_read = ?'); params.push(is_read ? 1 : 0); }
  if (is_starred !== undefined) { updates.push('is_starred = ?'); params.push(is_starred ? 1 : 0); }
  if (is_deleted !== undefined) { updates.push('is_deleted = ?'); params.push(is_deleted ? 1 : 0); }
  if (labels !== undefined) { updates.push('labels = ?'); params.push(JSON.stringify(labels)); }

  if (mailbox) {
    const mb = db.prepare('SELECT * FROM mailboxes WHERE user_id = ? AND name = ?')
      .get(req.userId, mailbox);
    if (!mb) return res.status(404).json({ error: 'Target mailbox not found' });
    updates.push('mailbox_id = ?');
    params.push(mb.id);
  }

  if (updates.length === 0) return res.status(400).json({ error: 'No valid updates' });

  params.push(req.params.id, req.userId);
  db.prepare(`UPDATE messages SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...params);

  res.json({ message: 'Updated successfully' });
});

// PATCH /api/messages/batch - Batch update
router.patch('/batch/update', authenticate, (req, res) => {
  const { ids, is_read, is_starred, is_deleted, mailbox } = req.body;
  
  if (!ids || !Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: 'Message IDs required' });
  }

  const db = getDB();
  const updates = [];
  const params = [];

  if (is_read !== undefined) { updates.push('is_read = ?'); params.push(is_read ? 1 : 0); }
  if (is_starred !== undefined) { updates.push('is_starred = ?'); params.push(is_starred ? 1 : 0); }
  if (is_deleted !== undefined) { updates.push('is_deleted = ?'); params.push(is_deleted ? 1 : 0); }

  if (mailbox) {
    const mb = db.prepare('SELECT * FROM mailboxes WHERE user_id = ? AND name = ?')
      .get(req.userId, mailbox);
    if (!mb) return res.status(404).json({ error: 'Target mailbox not found' });
    updates.push('mailbox_id = ?');
    params.push(mb.id);
  }

  if (updates.length === 0) return res.status(400).json({ error: 'No valid updates' });

  const placeholders = ids.map(() => '?').join(',');
  params.push(req.userId, ...ids);
  
  db.prepare(`UPDATE messages SET ${updates.join(', ')} WHERE user_id = ? AND id IN (${placeholders})`)
    .run(...params);

  res.json({ message: `Updated ${ids.length} messages` });
});

// DELETE /api/messages/:id - Permanently delete
router.delete('/:id', authenticate, (req, res) => {
  const db = getDB();
  const result = db.prepare('DELETE FROM messages WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.userId);
  
  if (result.changes === 0) return res.status(404).json({ error: 'Message not found' });
  
  res.json({ message: 'Message deleted' });
});

// GET /api/messages/:id/thread - Get thread
router.get('/:id/thread', authenticate, (req, res) => {
  const db = getDB();
  const message = db.prepare('SELECT * FROM messages WHERE id = ? AND user_id = ?')
    .get(req.params.id, req.userId);
  
  if (!message) return res.status(404).json({ error: 'Message not found' });

  const thread = db.prepare(`
    SELECT m.*, (SELECT COUNT(*) FROM attachments a WHERE a.message_id = m.id) as attachment_count
    FROM messages m
    WHERE m.thread_id = ? AND m.user_id = ? AND m.is_deleted = 0
    ORDER BY m.received_at ASC
  `).all(message.thread_id, req.userId);

  res.json(thread.map(m => ({
    ...m,
    to_addresses: JSON.parse(m.to_addresses || '[]'),
    cc_addresses: JSON.parse(m.cc_addresses || '[]'),
  })));
});

module.exports = router;
