// src/config/database.js
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const DB_PATH = process.env.DB_PATH || './data/mailwave.db';

// Ensure data directory exists
const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

let db;

function getDB() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initializeSchema();
  }
  return db;
}

function initializeSchema() {
  db.exec(`
    -- Users / Accounts
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT,
      avatar_url TEXT,
      quota_bytes INTEGER DEFAULT 1073741824,
      used_bytes INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      is_admin INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      last_login TEXT,
      settings TEXT DEFAULT '{}'
    );

    -- Mailboxes (folders)
    CREATE TABLE IF NOT EXISTS mailboxes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT DEFAULT 'custom',
      parent_id TEXT,
      uidvalidity INTEGER DEFAULT 1,
      uidnext INTEGER DEFAULT 1,
      subscribed INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (parent_id) REFERENCES mailboxes(id),
      UNIQUE(user_id, name)
    );

    -- Messages
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      mailbox_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      uid INTEGER,
      message_id TEXT,
      in_reply_to TEXT,
      thread_id TEXT,
      from_address TEXT NOT NULL,
      from_name TEXT,
      to_addresses TEXT NOT NULL,
      cc_addresses TEXT DEFAULT '[]',
      bcc_addresses TEXT DEFAULT '[]',
      reply_to TEXT,
      subject TEXT DEFAULT '',
      body_text TEXT DEFAULT '',
      body_html TEXT DEFAULT '',
      raw_size INTEGER DEFAULT 0,
      flags TEXT DEFAULT '[]',
      labels TEXT DEFAULT '[]',
      is_read INTEGER DEFAULT 0,
      is_starred INTEGER DEFAULT 0,
      is_deleted INTEGER DEFAULT 0,
      is_draft INTEGER DEFAULT 0,
      is_spam INTEGER DEFAULT 0,
      spam_score REAL DEFAULT 0,
      sent_at TEXT,
      received_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (mailbox_id) REFERENCES mailboxes(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Attachments
    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      filename TEXT NOT NULL,
      content_type TEXT DEFAULT 'application/octet-stream',
      size INTEGER DEFAULT 0,
      storage_path TEXT NOT NULL,
      content_id TEXT,
      is_inline INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
    );

    -- Contacts
    CREATE TABLE IF NOT EXISTS contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      email TEXT NOT NULL,
      name TEXT,
      avatar_url TEXT,
      frequency INTEGER DEFAULT 0,
      last_used TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      UNIQUE(user_id, email)
    );

    -- Sessions / Refresh tokens
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      refresh_token TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Email queue (for outbound sending)
    CREATE TABLE IF NOT EXISTS email_queue (
      id TEXT PRIMARY KEY,
      message_id TEXT NOT NULL,
      recipients TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      attempts INTEGER DEFAULT 0,
      last_attempt TEXT,
      error TEXT,
      scheduled_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
    );

    -- Aliases
    CREATE TABLE IF NOT EXISTS aliases (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      alias TEXT UNIQUE NOT NULL,
      target TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- Filters / Rules
    CREATE TABLE IF NOT EXISTS filters (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      conditions TEXT NOT NULL,
      actions TEXT NOT NULL,
      is_active INTEGER DEFAULT 1,
      priority INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- SMTP relay log
    CREATE TABLE IF NOT EXISTS smtp_log (
      id TEXT PRIMARY KEY,
      direction TEXT NOT NULL,
      from_address TEXT,
      to_address TEXT,
      message_id TEXT,
      status TEXT,
      ip_address TEXT,
      timestamp TEXT DEFAULT (datetime('now'))
    );

    -- Indexes
    CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_mailbox ON messages(mailbox_id);
    CREATE INDEX IF NOT EXISTS idx_messages_thread ON messages(thread_id);
    CREATE INDEX IF NOT EXISTS idx_messages_received ON messages(received_at);
    CREATE INDEX IF NOT EXISTS idx_messages_flags ON messages(is_read, is_starred, is_deleted);
    CREATE INDEX IF NOT EXISTS idx_attachments_message ON attachments(message_id);
    CREATE INDEX IF NOT EXISTS idx_contacts_user ON contacts(user_id);
  `);
}

function createDefaultMailboxes(userId) {
  const db = getDB();
  const { v4: uuidv4 } = require('uuid');
  
  const defaultFolders = [
    { name: 'INBOX', type: 'inbox' },
    { name: 'Sent', type: 'sent' },
    { name: 'Drafts', type: 'drafts' },
    { name: 'Trash', type: 'trash' },
    { name: 'Spam', type: 'spam' },
    { name: 'Starred', type: 'starred' },
    { name: 'Archive', type: 'archive' },
  ];

  const insert = db.prepare(`
    INSERT OR IGNORE INTO mailboxes (id, user_id, name, type)
    VALUES (?, ?, ?, ?)
  `);

  const insertMany = db.transaction((folders) => {
    for (const folder of folders) {
      insert.run(uuidv4(), userId, folder.name, folder.type);
    }
  });

  insertMany(defaultFolders);
}

module.exports = { getDB, createDefaultMailboxes };
