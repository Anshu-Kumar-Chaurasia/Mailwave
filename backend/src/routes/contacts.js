// src/routes/contacts.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../config/database');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, (req, res) => {
  const { search, limit = 20 } = req.query;
  const db = getDB();
  
  let query = 'SELECT * FROM contacts WHERE user_id = ?';
  const params = [req.userId];
  
  if (search) {
    query += ' AND (email LIKE ? OR name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  
  query += ' ORDER BY frequency DESC, name ASC LIMIT ?';
  params.push(parseInt(limit));
  
  res.json(db.prepare(query).all(...params));
});

router.post('/', authenticate, (req, res) => {
  const { email, name } = req.body;
  if (!email) return res.status(400).json({ error: 'Email required' });
  
  const db = getDB();
  const id = uuidv4();
  
  try {
    db.prepare('INSERT INTO contacts (id, user_id, email, name) VALUES (?, ?, ?, ?)')
      .run(id, req.userId, email.toLowerCase(), name || null);
    res.status(201).json({ id, email, name });
  } catch {
    res.status(409).json({ error: 'Contact already exists' });
  }
});

router.delete('/:id', authenticate, (req, res) => {
  const db = getDB();
  db.prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?').run(req.params.id, req.userId);
  res.json({ message: 'Contact deleted' });
});

module.exports = router;
