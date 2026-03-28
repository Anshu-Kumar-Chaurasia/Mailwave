// src/routes/ai.js
const express = require('express');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// POST /api/ai/compose - AI-powered email composition
router.post('/compose', authenticate, async (req, res) => {
  const { prompt, context, tone = 'professional', length = 'medium' } = req.body;

  if (!prompt) return res.status(400).json({ error: 'Prompt required' });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'AI features not configured. Set ANTHROPIC_API_KEY in .env' });
  }

  try {
    const systemPrompt = `You are an expert email writing assistant. Write clear, ${tone} emails.
    Length: ${length} (short=1-2 sentences, medium=1-3 paragraphs, long=detailed).
    Return ONLY the email body text, no subject line, no "Dear/Hi" unless it feels natural.
    Never include placeholder text like [Name] - write concrete content.`;

    const userMessage = context 
      ? `Context: ${context}\n\nWrite an email about: ${prompt}`
      : `Write an email about: ${prompt}`;

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }]
      })
    });

    if (!response.ok) throw new Error(`AI API error: ${response.status}`);
    
    const data = await response.json();
    const emailBody = data.content?.[0]?.text || '';

    res.json({ body: emailBody });
  } catch (err) {
    console.error('AI compose error:', err);
    res.status(500).json({ error: 'AI compose failed', details: err.message });
  }
});

// POST /api/ai/summarize - Summarize an email
router.post('/summarize', authenticate, async (req, res) => {
  const { subject, body } = req.body;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'AI features not configured' });

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 200,
        messages: [{
          role: 'user',
          content: `Summarize this email in 1-2 sentences:\nSubject: ${subject}\n\n${body}`
        }]
      })
    });

    const data = await response.json();
    res.json({ summary: data.content?.[0]?.text || '' });
  } catch (err) {
    res.status(500).json({ error: 'AI summarize failed' });
  }
});

// POST /api/ai/reply - Generate reply suggestions
router.post('/reply', authenticate, async (req, res) => {
  const { subject, body, style = 'professional' } = req.body;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'AI features not configured' });

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        messages: [{
          role: 'user',
          content: `Write a ${style} reply to this email:\nSubject: ${subject}\n\n${body}\n\nWrite only the reply body, no subject line.`
        }]
      })
    });

    const data = await response.json();
    res.json({ reply: data.content?.[0]?.text || '' });
  } catch (err) {
    res.status(500).json({ error: 'AI reply failed' });
  }
});

// POST /api/ai/subject - Generate subject line
router.post('/subject', authenticate, async (req, res) => {
  const { body } = req.body;
  
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'AI features not configured' });

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 50,
        messages: [{
          role: 'user',
          content: `Generate a concise, professional email subject line for this email body (respond with ONLY the subject, nothing else):\n\n${body}`
        }]
      })
    });

    const data = await response.json();
    res.json({ subject: data.content?.[0]?.text?.trim() || '' });
  } catch (err) {
    res.status(500).json({ error: 'AI subject generation failed' });
  }
});

module.exports = router;
