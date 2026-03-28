// src/services/smtpServer.js
const { SMTPServer } = require('smtp-server');
const { processIncomingEmail } = require('./emailService');
const { getDB } = require('../config/database');

function createSMTPServer() {
  const server = new SMTPServer({
    name: process.env.MAIL_SERVER_NAME || 'MailWave',
    banner: 'MailWave SMTP Server Ready',
    
    // Authentication for submission (port 587)
    onAuth(auth, session, callback) {
      const db = getDB();
      const bcrypt = require('bcryptjs');
      
      const user = db.prepare('SELECT * FROM users WHERE (email = ? OR username = ?) AND is_active = 1')
        .get(auth.username?.toLowerCase(), auth.username?.toLowerCase());
      
      if (!user) {
        return callback(new Error('Invalid credentials'));
      }
      
      bcrypt.compare(auth.credentials?.password || '', user.password_hash, (err, valid) => {
        if (err || !valid) {
          return callback(new Error('Invalid credentials'));
        }
        callback(null, { user: user.id });
      });
    },

    // Accept or reject based on recipient
    onRcptTo(address, session, callback) {
      const db = getDB();
      const domain = process.env.MAIL_DOMAIN || 'mailwave.local';
      const emailAddress = address.address.toLowerCase();
      
      // Accept if recipient domain matches ours
      if (emailAddress.endsWith(`@${domain}`)) {
        const user = db.prepare('SELECT id FROM users WHERE email = ? AND is_active = 1')
          .get(emailAddress);
        
        if (!user) {
          const err = new Error('No such user');
          err.responseCode = 550;
          return callback(err);
        }
        return callback();
      }
      
      // For relay - only allow authenticated users to send to external
      if (session.user) {
        return callback();
      }
      
      // Reject unauthenticated relay
      const err = new Error('Relay not permitted');
      err.responseCode = 550;
      callback(err);
    },

    // Process incoming message
    onData(stream, session, callback) {
      const chunks = [];
      
      stream.on('data', chunk => chunks.push(chunk));
      stream.on('end', async () => {
        const rawEmail = Buffer.concat(chunks);
        
        for (const rcpt of session.envelope.rcptTo) {
          try {
            await processIncomingEmail(rawEmail, rcpt.address);
          } catch (err) {
            console.error(`Failed to process email for ${rcpt.address}:`, err);
          }
        }
        
        callback(null, `250 OK: Message queued`);
      });
      
      stream.on('error', callback);
    },

    // Logging
    logger: {
      info: (...args) => console.log('[SMTP]', ...args),
      debug: () => {},
      error: (...args) => console.error('[SMTP]', ...args),
    },
    
    disabledCommands: process.env.NODE_ENV === 'production' ? [] : [],
    hideSTARTTLS: false,
    allowInsecureAuth: process.env.NODE_ENV !== 'production',
    maxClients: 100,
    maxAllowedUnauthenticatedCommands: 10,
  });

  server.on('error', err => {
    console.error('SMTP Server error:', err);
  });

  return server;
}

function startSMTPServer() {
  const smtpPort = parseInt(process.env.SMTP_PORT || '2525'); // Use 2525 for non-root dev
  
  const server = createSMTPServer();
  
  server.listen(smtpPort, '0.0.0.0', () => {
    console.log(`📧 SMTP Server listening on port ${smtpPort}`);
  });
  
  return server;
}

module.exports = { createSMTPServer, startSMTPServer };
