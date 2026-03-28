# MailWave — Full-Stack Email System

A complete, production-ready email system with SMTP/IMAP protocols, rich webmail UI, and optional AI features powered by Claude.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- npm or yarn

### 1. Setup Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your config (at minimum set MAIL_DOMAIN)
npm install
npm start
```

Backend runs at: `http://localhost:3001`

### 2. Setup Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at: `http://localhost:5173`

### 3. Open your browser

Navigate to `http://localhost:5173` → Register an account → Start sending emails!

---

## 🐳 Docker (Recommended for Production)

```bash
cp backend/.env.example .env
# Edit .env
docker-compose up -d
```

Access at `http://localhost` (or your server's IP/domain)

---

## 📧 Email Architecture

```
┌─────────────────────────────────────────────────┐
│                  MailWave Stack                 │
├─────────────────┬───────────────────────────────┤
│   Frontend      │   React + Vite + TailwindCSS  │
│   (Port 5173)   │   Rich webmail UI              │
├─────────────────┼───────────────────────────────┤
│   Backend API   │   Express.js REST API          │
│   (Port 3001)   │   JWT Auth + SQLite DB         │
├─────────────────┼───────────────────────────────┤
│   SMTP Server   │   Receives incoming email      │
│   (Port 2525)   │   via smtp-server library      │
├─────────────────┼───────────────────────────────┤
│   SMTP Relay    │   Sends outgoing email via     │
│                 │   Nodemailer + relay/direct    │
└─────────────────┴───────────────────────────────┘
```

### Protocols Supported
- **SMTP** (ports 25, 465, 587, 2525) — receiving and sending email
- **REST API** — webmail client communication
- **JWT** — authentication with refresh token rotation

---

## 🔑 Configuration (.env)

| Variable | Description | Required |
|---|---|---|
| `MAIL_DOMAIN` | Your email domain (e.g. `mail.example.com`) | ✅ |
| `JWT_SECRET` | Secret for signing access tokens | ✅ |
| `REFRESH_TOKEN_SECRET` | Secret for refresh tokens | ✅ |
| `ANTHROPIC_API_KEY` | Claude API key for AI features | Optional |
| `SMTP_RELAY_HOST` | External SMTP relay (e.g. SendGrid) | Optional |
| `SMTP_RELAY_USER` | SMTP relay username | Optional |
| `SMTP_RELAY_PASS` | SMTP relay password | Optional |
| `ENABLE_SMTP` | Start built-in SMTP server | Optional |

---

## 📮 Sending Real Emails (Production)

To send emails to actual recipients, configure an SMTP relay:

### Option A: SendGrid
```env
SMTP_RELAY_HOST=smtp.sendgrid.net
SMTP_RELAY_PORT=587
SMTP_RELAY_USER=apikey
SMTP_RELAY_PASS=your-sendgrid-api-key
```

### Option B: Gmail SMTP
```env
SMTP_RELAY_HOST=smtp.gmail.com
SMTP_RELAY_PORT=587
SMTP_RELAY_USER=your@gmail.com
SMTP_RELAY_PASS=your-app-password
```

### Option C: Direct SMTP (Advanced)
Requires proper DNS records:
- **MX record** pointing to your server
- **SPF record**: `v=spf1 a mx ~all`
- **DKIM** keys (optional, configured in .env)
- **PTR/rDNS** record from your host

---

## 🤖 AI Features

Powered by Claude (Anthropic). Requires `ANTHROPIC_API_KEY` in `.env`.

- **AI Compose** — Describe what you want to say, AI writes it
- **AI Reply** — One-click smart reply generation  
- **AI Summarize** — TL;DR for long emails
- **AI Subject** — Auto-generate subject lines from body

---

## 📁 Project Structure

```
mailwave/
├── backend/
│   ├── src/
│   │   ├── server.js          # Express app entry point
│   │   ├── config/
│   │   │   └── database.js    # SQLite schema + init
│   │   ├── middleware/
│   │   │   └── auth.js        # JWT middleware
│   │   ├── routes/
│   │   │   ├── auth.js        # Register/login/refresh
│   │   │   ├── messages.js    # Email CRUD + send
│   │   │   ├── mailboxes.js   # Folder management
│   │   │   ├── contacts.js    # Address book
│   │   │   └── ai.js          # AI features
│   │   └── services/
│   │       ├── emailService.js  # Nodemailer + parser
│   │       └── smtpServer.js    # Built-in SMTP server
│   ├── .env.example
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── main.jsx           # Entry point
│   │   ├── App.jsx            # Router + auth guards
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx
│   │   │   ├── RegisterPage.jsx
│   │   │   └── MailApp.jsx    # Main app shell
│   │   ├── components/
│   │   │   ├── Sidebar.jsx    # Navigation + folders
│   │   │   ├── MessageList.jsx # Email list
│   │   │   ├── MessageView.jsx # Email reader
│   │   │   └── ComposeModal.jsx # Rich text composer
│   │   ├── store/
│   │   │   └── useStore.js    # Zustand global state
│   │   └── utils/
│   │       ├── api.js         # API client
│   │       └── format.js      # Date/text helpers
│   └── package.json
│
├── docker-compose.yml
└── README.md
```

---

## 🔒 Security Features

- **bcrypt** password hashing (cost factor 12)
- **JWT** access tokens (7d) + refresh tokens (30d)
- **Helmet.js** security headers
- **Rate limiting** on all API routes (stricter on auth)
- **CORS** configuration
- **XSS sanitization** with DOMPurify on HTML emails
- **Input validation** on all endpoints

---

## 📝 API Reference

### Auth
| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login |
| POST | `/api/auth/refresh` | Refresh tokens |
| POST | `/api/auth/logout` | Logout |
| GET | `/api/auth/me` | Get profile |

### Messages
| Method | Path | Description |
|---|---|---|
| GET | `/api/messages` | List messages (filter by mailbox) |
| GET | `/api/messages/:id` | Get single message |
| POST | `/api/messages/send` | Send email |
| PATCH | `/api/messages/:id` | Update flags/folder |
| DELETE | `/api/messages/:id` | Permanent delete |
| GET | `/api/messages/:id/thread` | Get email thread |

### Mailboxes
| Method | Path | Description |
|---|---|---|
| GET | `/api/mailboxes` | List folders + counts |
| POST | `/api/mailboxes` | Create folder |
| DELETE | `/api/mailboxes/:id` | Delete folder |

### AI
| Method | Path | Description |
|---|---|---|
| POST | `/api/ai/compose` | AI-write email from prompt |
| POST | `/api/ai/reply` | Generate smart reply |
| POST | `/api/ai/summarize` | Summarize email |
| POST | `/api/ai/subject` | Generate subject line |

---

## License

MIT — use freely for personal and commercial projects.
