// src/routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getDB, createDefaultMailboxes } = require('../config/database');
const { generateTokens, authenticate } = require('../middleware/auth');

const router = express.Router();

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { username, email, password, displayName } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email format' });
    }

    const usernameRegex = /^[a-zA-Z0-9._-]{3,30}$/;
    if (!usernameRegex.test(username)) {
      return res.status(400).json({ error: 'Username must be 3-30 characters, alphanumeric with . _ -' });
    }

    const db = getDB();

    const existing = db.prepare('SELECT id FROM users WHERE email = ? OR username = ?').get(email, username);
    if (existing) {
      return res.status(409).json({ error: 'Email or username already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = uuidv4();

    db.prepare(`
      INSERT INTO users (id, username, email, password_hash, display_name)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId, username.toLowerCase(), email.toLowerCase(), passwordHash, displayName || username);

    createDefaultMailboxes(userId);

    const { accessToken, refreshToken } = generateTokens(userId);

    // Store refresh token
    db.prepare(`
      INSERT INTO sessions (id, user_id, refresh_token, expires_at, ip_address, user_agent)
      VALUES (?, ?, ?, datetime('now', '+30 days'), ?, ?)
    `).run(uuidv4(), userId, refreshToken, req.ip, req.get('User-Agent'));

    const user = db.prepare('SELECT id, username, email, display_name, is_admin, created_at FROM users WHERE id = ?').get(userId);

    res.status(201).json({
      message: 'Account created successfully',
      user,
      accessToken,
      refreshToken
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const db = getDB();
    const user = db.prepare('SELECT * FROM users WHERE (email = ? OR username = ?) AND is_active = 1')
      .get(email.toLowerCase(), email.toLowerCase());

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const passwordValid = await bcrypt.compare(password, user.password_hash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    db.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").run(user.id);

    const { accessToken, refreshToken } = generateTokens(user.id);

    db.prepare(`
      INSERT INTO sessions (id, user_id, refresh_token, expires_at, ip_address, user_agent)
      VALUES (?, ?, ?, datetime('now', '+30 days'), ?, ?)
    `).run(uuidv4(), user.id, refreshToken, req.ip, req.get('User-Agent'));

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        display_name: user.display_name,
        is_admin: user.is_admin,
        settings: JSON.parse(user.settings || '{}')
      },
      accessToken,
      refreshToken
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// POST /api/auth/refresh
router.post('/refresh', (req, res) => {
  const { refreshToken } = req.body;
  
  if (!refreshToken) {
    return res.status(401).json({ error: 'Refresh token required' });
  }

  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(
      refreshToken,
      process.env.REFRESH_TOKEN_SECRET || (process.env.JWT_SECRET || 'dev-secret') + '_refresh'
    );

    const db = getDB();
    const session = db.prepare(`
      SELECT s.*, u.is_active FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.refresh_token = ? AND s.expires_at > datetime('now')
    `).get(refreshToken);

    if (!session || !session.is_active) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(decoded.userId);

    // Rotate refresh token
    db.prepare('UPDATE sessions SET refresh_token = ?, expires_at = datetime(\'now\', \'+30 days\') WHERE id = ?')
      .run(newRefreshToken, session.id);

    res.json({ accessToken, refreshToken: newRefreshToken });
  } catch (err) {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

// POST /api/auth/logout
router.post('/logout', authenticate, (req, res) => {
  const { refreshToken } = req.body;
  const db = getDB();
  
  if (refreshToken) {
    db.prepare('DELETE FROM sessions WHERE refresh_token = ?').run(refreshToken);
  } else {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.userId);
  }

  res.json({ message: 'Logged out successfully' });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  const db = getDB();
  const user = db.prepare(`
    SELECT id, username, email, display_name, avatar_url, is_admin, 
           quota_bytes, used_bytes, created_at, last_login, settings
    FROM users WHERE id = ?
  `).get(req.userId);

  if (!user) return res.status(404).json({ error: 'User not found' });
  
  user.settings = JSON.parse(user.settings || '{}');
  res.json(user);
});

// PUT /api/auth/profile
router.put('/profile', authenticate, async (req, res) => {
  const { displayName, currentPassword, newPassword, settings } = req.body;
  const db = getDB();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.userId);

  if (newPassword) {
    if (!currentPassword) return res.status(400).json({ error: 'Current password required' });
    const valid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Current password incorrect' });
    if (newPassword.length < 8) return res.status(400).json({ error: 'New password too short' });
    
    const hash = await bcrypt.hash(newPassword, 12);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hash, req.userId);
  }

  if (displayName) {
    db.prepare("UPDATE users SET display_name = ?, updated_at = datetime('now') WHERE id = ?").run(displayName, req.userId);
  }

  if (settings) {
    db.prepare("UPDATE users SET settings = ?, updated_at = datetime('now') WHERE id = ?")
      .run(JSON.stringify(settings), req.userId);
  }

  res.json({ message: 'Profile updated successfully' });
});

module.exports = router;
