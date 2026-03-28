// src/routes/admin.js
const express = require('express');
const { getDB } = require('../config/database');
const { authenticate, requireAdmin } = require('../middleware/auth');

const router = express.Router();

// All admin routes require authentication + admin flag
router.use(authenticate, requireAdmin);

// GET /api/admin/stats - Dashboard stats
router.get('/stats', (req, res) => {
  const db = getDB();

  const totalUsers    = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  const activeUsers   = db.prepare('SELECT COUNT(*) as c FROM users WHERE is_active = 1').get().c;
  const adminUsers    = db.prepare('SELECT COUNT(*) as c FROM users WHERE is_admin = 1').get().c;
  const totalMessages = db.prepare('SELECT COUNT(*) as c FROM messages').get().c;
  const todayMessages = db.prepare("SELECT COUNT(*) as c FROM messages WHERE received_at >= date('now')").get().c;
  const totalSessions = db.prepare("SELECT COUNT(*) as c FROM sessions WHERE expires_at > datetime('now')").get().c;

  res.json({
    totalUsers,
    activeUsers,
    adminUsers,
    totalMessages,
    todayMessages,
    activeSessions: totalSessions,
  });
});

// GET /api/admin/users - List all users
router.get('/users', (req, res) => {
  const db = getDB();
  const { search, page = 1, limit = 20 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let query = `
    SELECT u.id, u.username, u.email, u.display_name, u.is_active, u.is_admin,
           u.created_at, u.last_login,
           COUNT(DISTINCT m.id) as message_count,
           COUNT(DISTINCT s.id) as session_count
    FROM users u
    LEFT JOIN messages m ON m.user_id = u.id
    LEFT JOIN sessions s ON s.user_id = u.id AND s.expires_at > datetime('now')
  `;
  const params = [];

  if (search) {
    query += ` WHERE u.username LIKE ? OR u.email LIKE ? OR u.display_name LIKE ?`;
    const s = `%${search}%`;
    params.push(s, s, s);
  }

  query += ` GROUP BY u.id ORDER BY u.created_at DESC LIMIT ? OFFSET ?`;
  params.push(parseInt(limit), offset);

  const countQuery = `SELECT COUNT(*) as total FROM users u` + (search ? ` WHERE u.username LIKE ? OR u.email LIKE ? OR u.display_name LIKE ?` : '');
  const countParams = search ? [`%${search}%`, `%${search}%`, `%${search}%`] : [];
  const { total } = db.prepare(countQuery).get(...countParams);

  const users = db.prepare(query).all(...params);

  res.json({
    users,
    pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
  });
});

// PATCH /api/admin/users/:id - Update user (toggle active, toggle admin, change display name)
router.patch('/users/:id', (req, res) => {
  const db = getDB();
  const { is_active, is_admin, display_name } = req.body;
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);

  if (!target) return res.status(404).json({ error: 'User not found' });

  // Prevent admin from demoting themselves
  if (req.params.id === req.userId && is_admin === false) {
    return res.status(400).json({ error: 'You cannot remove your own admin privileges' });
  }

  const updates = [];
  const params = [];

  if (is_active !== undefined) { updates.push('is_active = ?'); params.push(is_active ? 1 : 0); }
  if (is_admin !== undefined)  { updates.push('is_admin = ?');  params.push(is_admin  ? 1 : 0); }
  if (display_name !== undefined) { updates.push('display_name = ?'); params.push(display_name); }

  if (updates.length === 0) return res.status(400).json({ error: 'Nothing to update' });

  params.push(req.params.id);
  db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...params);

  res.json({ message: 'User updated successfully' });
});

// DELETE /api/admin/users/:id - Delete user and all their data
router.delete('/users/:id', (req, res) => {
  if (req.params.id === req.userId) {
    return res.status(400).json({ error: 'You cannot delete your own account from admin panel' });
  }
  const db = getDB();
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ message: 'User deleted successfully' });
});

// GET /api/admin/messages - View all messages across all users
router.get('/messages', (req, res) => {
  const db = getDB();
  const { page = 1, limit = 30, userId } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  let query = `
    SELECT m.id, m.subject, m.from_address, m.from_name, m.to_addresses,
           m.is_read, m.received_at, m.is_draft, m.is_spam,
           u.username, u.email as user_email
    FROM messages m
    JOIN users u ON m.user_id = u.id
    WHERE m.is_deleted = 0
  `;
  const params = [];

  if (userId) {
    query += ` AND m.user_id = ?`;
    params.push(userId);
  }

  const total = db.prepare(`SELECT COUNT(*) as c FROM messages m JOIN users u ON m.user_id = u.id WHERE m.is_deleted = 0` + (userId ? ' AND m.user_id = ?' : '')).get(...(userId ? [userId] : [])).c;

  query += ` ORDER BY m.received_at DESC LIMIT ? OFFSET ?`;
  params.push(parseInt(limit), offset);

  const messages = db.prepare(query).all(...params);

  res.json({
    messages: messages.map(m => ({ ...m, to_addresses: JSON.parse(m.to_addresses || '[]') })),
    pagination: { total, page: parseInt(page), limit: parseInt(limit), pages: Math.ceil(total / parseInt(limit)) }
  });
});

// DELETE /api/admin/messages/:id - Delete any message
router.delete('/messages/:id', (req, res) => {
  const db = getDB();
  const result = db.prepare('DELETE FROM messages WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Message not found' });
  res.json({ message: 'Message deleted' });
});

// GET /api/admin/sessions - View active sessions
router.get('/sessions', (req, res) => {
  const db = getDB();
  const sessions = db.prepare(`
    SELECT s.id, s.created_at, s.expires_at, s.ip_address, s.user_agent,
           u.username, u.email
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.expires_at > datetime('now')
    ORDER BY s.created_at DESC
    LIMIT 100
  `).all();
  res.json({ sessions });
});

// DELETE /api/admin/sessions/:id - Revoke a session
router.delete('/sessions/:id', (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM sessions WHERE id = ?').run(req.params.id);
  res.json({ message: 'Session revoked' });
});

// POST /api/admin/users/:id/reset-password - Force reset password
router.post('/users/:id/reset-password', async (req, res) => {
  const { newPassword } = req.body;
  if (!newPassword || newPassword.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  const bcrypt = require('bcryptjs');
  const hash = await bcrypt.hash(newPassword, 12);
  const db = getDB();
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id);
  // Invalidate all sessions
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.params.id);
  res.json({ message: 'Password reset and all sessions revoked' });
});

module.exports = router;
