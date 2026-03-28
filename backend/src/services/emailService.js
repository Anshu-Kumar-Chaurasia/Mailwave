// src/services/emailService.js
const nodemailer = require('nodemailer');
const { simpleParser } = require('mailparser');
const { v4: uuidv4 } = require('uuid');
const { getDB } = require('../config/database');

// Create SMTP transporter for outbound mail
function createTransporter() {
  const isDev = process.env.NODE_ENV !== 'production';
  
  if (isDev) {
    // In development, use Ethereal (fake SMTP) or configure your own
    return nodemailer.createTransport({
      host: process.env.SMTP_RELAY_HOST || 'smtp.ethereal.email',
      port: parseInt(process.env.SMTP_RELAY_PORT || '587'),
      secure: false,
      auth: process.env.SMTP_RELAY_USER ? {
        user: process.env.SMTP_RELAY_USER,
        pass: process.env.SMTP_RELAY_PASS,
      } : undefined,
      tls: { rejectUnauthorized: false }
    });
  }

  // Production: Direct SMTP or relay
  return nodemailer.createTransport({
    host: process.env.SMTP_RELAY_HOST || 'localhost',
    port: parseInt(process.env.SMTP_RELAY_PORT || '25'),
    secure: process.env.SMTP_RELAY_SECURE === 'true',
    auth: process.env.SMTP_RELAY_USER ? {
      user: process.env.SMTP_RELAY_USER,
      pass: process.env.SMTP_RELAY_PASS,
    } : undefined,
  });
}

async function sendEmail({ from, to, cc, bcc, subject, text, html, messageId, inReplyTo, attachments }) {
  const transporter = createTransporter();

  const toAddresses = (Array.isArray(to) ? to : [to]).map(addr => 
    typeof addr === 'string' ? addr : `${addr.name} <${addr.address}>`
  );

  const mailOptions = {
    from: from.name ? `"${from.name}" <${from.address}>` : from.address,
    to: toAddresses.join(', '),
    cc: cc && cc.length > 0 ? (Array.isArray(cc) ? cc : [cc]).join(', ') : undefined,
    bcc: bcc && bcc.length > 0 ? (Array.isArray(bcc) ? bcc : [bcc]).join(', ') : undefined,
    subject,
    text,
    html: html || undefined,
    messageId,
    inReplyTo: inReplyTo || undefined,
    attachments: attachments || [],
    headers: {
      'X-Mailer': 'MailWave/1.0',
    }
  };

  try {
    const info = await transporter.sendMail(mailOptions);
    console.log(`Email sent: ${info.messageId}`);
    if (info.testMessageUrl) {
      console.log(`Preview URL: ${nodemailer.getTestMessageUrl(info)}`);
    }
    return { success: true, messageId: info.messageId, previewUrl: nodemailer.getTestMessageUrl(info) };
  } catch (err) {
    console.error('Email send error:', err);
    throw err;
  }
}

// Process incoming email and store in database
async function processIncomingEmail(rawEmail, toAddress) {
  try {
    const parsed = await simpleParser(rawEmail);
    const db = getDB();

    // Find the recipient user
    const user = db.prepare('SELECT * FROM users WHERE email = ? AND is_active = 1')
      .get(toAddress.toLowerCase());
    
    if (!user) {
      console.log(`No user found for address: ${toAddress}`);
      return false;
    }

    // Get INBOX
    const inbox = db.prepare("SELECT * FROM mailboxes WHERE user_id = ? AND type = 'inbox'")
      .get(user.id);

    if (!inbox) {
      console.error(`No inbox found for user: ${user.id}`);
      return false;
    }

    // Determine thread
    let threadId = uuidv4();
    if (parsed.inReplyTo) {
      const parentMsg = db.prepare('SELECT thread_id FROM messages WHERE message_id = ?')
        .get(parsed.inReplyTo);
      if (parentMsg) threadId = parentMsg.thread_id;
    }

    const messageId = uuidv4();
    const fromAddress = parsed.from?.value?.[0]?.address || 'unknown@unknown.com';
    const fromName = parsed.from?.value?.[0]?.name || '';
    const toAddresses = (parsed.to?.value || []).map(a => a.address);
    const ccAddresses = (parsed.cc?.value || []).map(a => a.address);
    
    // Spam check (simple heuristic)
    const spamScore = calculateSpamScore(parsed);
    const targetMailbox = spamScore > 0.7 ? 
      db.prepare("SELECT * FROM mailboxes WHERE user_id = ? AND type = 'spam'").get(user.id) :
      inbox;

    db.prepare(`
      INSERT INTO messages (
        id, mailbox_id, user_id, message_id, in_reply_to, thread_id,
        from_address, from_name, to_addresses, cc_addresses,
        subject, body_text, body_html, raw_size, is_read, spam_score, received_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, datetime('now'))
    `).run(
      messageId, targetMailbox.id, user.id,
      parsed.messageId || `<${messageId}@received>`,
      parsed.inReplyTo || null, threadId,
      fromAddress, fromName,
      JSON.stringify(toAddresses), JSON.stringify(ccAddresses),
      parsed.subject || '(no subject)',
      parsed.text || '', parsed.html || '',
      rawEmail.length, spamScore
    );

    // Handle attachments
    if (parsed.attachments && parsed.attachments.length > 0) {
      const fs = require('fs');
      const path = require('path');
      const attachmentDir = process.env.ATTACHMENTS_PATH || './data/attachments';
      
      if (!fs.existsSync(attachmentDir)) {
        fs.mkdirSync(attachmentDir, { recursive: true });
      }

      for (const attachment of parsed.attachments) {
        const attachId = uuidv4();
        const storagePath = path.join(attachmentDir, attachId);
        
        fs.writeFileSync(storagePath, attachment.content);
        
        db.prepare(`
          INSERT INTO attachments (id, message_id, filename, content_type, size, storage_path, content_id, is_inline)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          attachId, messageId,
          attachment.filename || 'attachment',
          attachment.contentType || 'application/octet-stream',
          attachment.size || attachment.content.length,
          storagePath,
          attachment.cid || null,
          attachment.contentDisposition === 'inline' ? 1 : 0
        );
      }
    }

    // Update/create contact
    try {
      db.prepare(`
        INSERT INTO contacts (id, user_id, email, name, frequency, last_used)
        VALUES (?, ?, ?, ?, 1, datetime('now'))
        ON CONFLICT(user_id, email) DO UPDATE SET frequency = frequency + 1, last_used = datetime('now')
      `).run(uuidv4(), user.id, fromAddress.toLowerCase(), fromName || null);
    } catch (e) { /* ignore */ }

    console.log(`Stored email for ${toAddress}: ${parsed.subject}`);
    return true;
  } catch (err) {
    console.error('Process incoming email error:', err);
    return false;
  }
}

function calculateSpamScore(parsed) {
  let score = 0;
  const subject = (parsed.subject || '').toLowerCase();
  const text = (parsed.text || '').toLowerCase();
  
  const spamKeywords = ['viagra', 'casino', 'lottery', 'winner', 'prize', 'click here', 
                         'free money', 'make money fast', 'lose weight', 'enlargement'];
  
  for (const keyword of spamKeywords) {
    if (subject.includes(keyword) || text.includes(keyword)) score += 0.15;
  }
  
  if (!parsed.from?.value?.[0]?.address) score += 0.3;
  
  return Math.min(score, 1.0);
}

module.exports = { sendEmail, processIncomingEmail };
