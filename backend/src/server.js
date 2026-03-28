// src/server.js
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

// Initialize database
const { getDB } = require('./config/database');
getDB(); // Initialize schema

// Routes
const authRoutes = require('./routes/auth');
const messageRoutes = require('./routes/messages');
const mailboxRoutes = require('./routes/mailboxes');
const contactRoutes = require('./routes/contacts');
const aiRoutes = require('./routes/ai');
const adminRoutes = require('./routes/admin');
const { authenticate } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false, // Allow frontend
  crossOriginEmbedderPolicy: false,
}));

// CORS
app.use(cors({
  origin: process.env.FRONTEND_URL || ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(compression());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '200'),
  message: { error: 'Too many requests, please try again later' },
});
app.use('/api/', limiter);

// Stricter limit for auth
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many authentication attempts' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/mailboxes', mailboxRoutes);
app.use('/api/contacts', contactRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);

// Attachments serving
app.get('/api/attachments/:id', authenticate, (req, res) => {
  const db = getDB();
  const attachment = db.prepare('SELECT * FROM attachments WHERE id = ?').get(req.params.id);
  
  if (!attachment) return res.status(404).json({ error: 'Attachment not found' });
  
  // Verify user owns the message
  const message = db.prepare('SELECT user_id FROM messages WHERE id = ?').get(attachment.message_id);
  if (!message || message.user_id !== req.userId) {
    return res.status(403).json({ error: 'Access denied' });
  }
  
  if (!fs.existsSync(attachment.storage_path)) {
    return res.status(404).json({ error: 'Attachment file not found' });
  }
  
  res.setHeader('Content-Type', attachment.content_type);
  res.setHeader('Content-Disposition', `attachment; filename="${attachment.filename}"`);
  res.sendFile(path.resolve(attachment.storage_path));
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    version: '1.0.0',
    server: process.env.MAIL_SERVER_NAME || 'MailWave',
    domain: process.env.MAIL_DOMAIN || 'mailwave.local',
    timestamp: new Date().toISOString()
  });
});

// 404 for unknown API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ 
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message 
  });
});

// Start HTTP server
const server = app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════╗
║           MailWave Email Server           ║
╠═══════════════════════════════════════════╣
║  API:    http://localhost:${PORT}           ║
║  Health: http://localhost:${PORT}/api/health║
║  Env:    ${(process.env.NODE_ENV || 'development').padEnd(32)}║
╚═══════════════════════════════════════════╝
  `);
});

// Start SMTP server (optional, for receiving emails)
if (process.env.ENABLE_SMTP === 'true') {
  try {
    const { startSMTPServer } = require('./services/smtpServer');
    startSMTPServer();
  } catch (err) {
    console.warn('SMTP server not started:', err.message);
  }
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down...');
  server.close(() => {
    process.exit(0);
  });
});

module.exports = app;
