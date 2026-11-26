# AdvoHQ Marketplace Portal

> A self-hosted legal services marketplace where clients browse specialist law firms, submit documents or queries, and receive a finished Word document or written reply — all in a single Node.js process with no external dependencies.

---

## Overview

AdvoHQ Marketplace Portal is a full-stack web application that connects clients with legal professionals across ten practice areas. Clients browse a directory of firms, choose a service tier, and submit their work. Reviewers open a firm-specific inbox, optionally use AI assistance via the Gemini API, and send a completed response back to the client.

```
Client                         Server (Node.js + SQLite)             Reviewer
  │                                        │                              │
  ├── Browse directory ──────────────────► │                              │
  ├── Submit document/query ─────────────► │ ◄── Firm inbox ─────────────┤
  │                                        │ ──── Gemini AI (optional) ──►│
  │◄─── Receive .docx / reply ────────────┤◄─── Send response ───────────┤
```

There are **no npm packages to install**. Everything — HTTP server, SQLite persistence, session auth, file parsing, DOCX export, and Gemini integration — is implemented using Node.js built-ins and bundled libraries.

---

## Features

| Feature | Detail |
|---|---|
| **Marketplace directory** | Browse firms by practice area (AI, IP, Space, Fintech, Robotics, and more) with listed prices in INR and turnaround times |
| **Three service tiers** | **Review** – annotated document review; **Draft** – complete new document; **Consult** – private written reply |
| **File upload & extraction** | PDF, DOCX, TXT, and Markdown up to 15 MB; text is extracted server-side for reviewer viewing |
| **AI-assisted reviewing** | Optional Gemini API integration; reviewers click **Generate** to get a structured draft or clarification note |
| **DOCX export** | Review and Draft responses are delivered as a `.docx` Word file; Consult returns a formatted written reply |
| **Role-based access** | Clients see only their own requests; reviewers see only their firm's queue; identities are never cross-exposed |
| **Demo mode** | A single-user local mode (`DEMO_MODE=1`) lets you experience both Client and Reviewer roles without configuring accounts |
| **SQLite persistence** | All requests and file blobs are stored in a local `data/` directory — no external database required |
| **HTTPS support** | Run behind Caddy (included `Caddyfile`) or supply your own TLS key/cert directly to Node |
| **Zero npm dependencies** | Node.js 22.13+ built-ins only; bundled PDF.js for client-side PDF rendering |

---

## Practice Areas

`Space` · `Robotics` · `IP` · `Defence` · `AI` · `Media` · `Telecom` · `Cybersecurity` · `Data Privacy` · `Fintech`

---

## Architecture

```
AdvoHQ_Marketplace_Portal/
├── src/
│   ├── server.mjs      # HTTP/HTTPS server, session auth, routing, file handling
│   ├── portal.mjs      # API handlers (create, list, review, send, download, Gemini)
│   ├── catalog.mjs     # Firm catalog — built-in sample firms or custom JSON
│   ├── docx.mjs        # DOCX generation for Review and Draft responses
│   ├── sample.mjs      # Demo data seeding
│   └── schema.sql      # SQLite schema (requests table + indexes)
├── public/
│   ├── marketplace.html / marketplace.js / marketplace.css  # Client-facing directory & request flow
│   ├── index.html / app.js / style.css                      # Reviewer & client workspace dashboard
│   ├── extract.js      # Client-side text extraction helper
│   └── pdf.min.mjs / pdf.worker.min.mjs                     # Bundled PDF.js (Apache 2.0)
├── Caddyfile           # Caddy reverse-proxy config for HTTPS deployments
├── .env.example        # All supported environment variables with comments
└── package.json        # Project metadata; no dependencies block
```

### Request lifecycle

1. **Client** submits a title, service type, firm, optional instructions, and an optional file attachment.
2. **Server** extracts text from the file (PDF → PDF.js, DOCX → custom parser, TXT/MD → plain), stores everything in SQLite and the raw file in `data/originals/`.
3. **Reviewer** opens the firm inbox, reads extracted text, optionally calls Gemini with custom instructions, edits the draft inline, and clicks **Send**.
4. **Client** receives the finalised reply (`.docx` download for Review/Draft, text for Consult) in their Requests dashboard.

---

## Quick Start (Local / macOS)

Requires **Node.js ≥ 22.13**. No packages to install.

```sh
# 1. Enter the project folder
cd advohq-marketplace-portal

# 2. Copy the example env file
cp .env.example .env

# 3. Set your Gemini API key (get one free at https://aistudio.google.com)
open -e .env   # or use any text editor

# 4. Start the server
npm start
```

Open **http://127.0.0.1:3000** in your browser.

- `/` → Marketplace directory (Client view)
- `/workspace` → Requests dashboard (Client + Reviewer view)

If port 3000 is taken: `PORT=3001 npm start` → open http://127.0.0.1:3001

> **Demo mode** (`DEMO_MODE=1`, the default) runs both roles locally in one browser tab. A reviewer dropdown lets you switch between firm inboxes. No account setup required.

---

## Configuration

All settings live in `.env` (copy from `.env.example`):

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | *(required for AI)* | Google AI Studio key — Gemini is optional for manual review |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Override the Gemini model used for generation |
| `DEMO_MODE` | `1` | `1` = single local user; `0` = separate account login |
| `PORTAL_ACCOUNTS_JSON` | — | JSON array of `{username, password, role, firmId?}` for production |
| `SESSION_SECRET` | *(random on start)* | HMAC secret for session cookies — must be 32+ chars in production |
| `HOST` | `127.0.0.1` | Bind address |
| `PORT` | `3000` | Listen port |
| `COOKIE_SECURE` | `0` | Set `1` when behind Caddy or using direct TLS |
| `TLS_KEY_FILE` | — | Absolute path to PEM private key (direct HTTPS) |
| `TLS_CERT_FILE` | — | Absolute path to PEM full-chain certificate (direct HTTPS) |
| `PORTAL_FIRMS_JSON` | *(built-in sample)* | JSON array of firm objects — see `.env.example` for schema |

### Adding firms

Each firm in `PORTAL_FIRMS_JSON` requires:

```json
{
  "id": "orbit",
  "name": "Orbit Legal",
  "monogram": "OL",
  "brief": "Commercial agreements for aerospace companies.",
  "fields": ["Space", "Defence"],
  "review":  [2499, "2 days"],
  "draft":   [5499, "4 days"],
  "consult": [50,   "Reply in 1–2 days"]
}
```

> Use stable `id` values for firms that already have stored requests. Changing an ID orphans existing records.

### Adding accounts (production)

```json
[
  {"username": "alice",   "password": "strongpassword123!", "role": "reviewer", "firmId": "orbit"},
  {"username": "client1", "password": "strongpassword456!", "role": "client"}
]
```

Passwords must be **at least 12 characters**. Generate `SESSION_SECRET` with:

```sh
openssl rand -hex 32
```

---

## HTTPS Deployment

### Option A — Caddy (recommended)

Point your domain at the server, open ports 80 and 443, then:

```sh
# Keep Node on localhost
npm start

# In another terminal, from the project folder:
ADVOHQ_DOMAIN=portal.yourdomain.com caddy run --config Caddyfile --adapter caddyfile
```

Caddy auto-provisions a Let's Encrypt certificate and proxies to Node. Set `COOKIE_SECURE=1` in `.env`.

### Option B — Direct TLS

If you already manage your own certificates:

```env
TLS_KEY_FILE=/path/to/privkey.pem
TLS_CERT_FILE=/path/to/fullchain.pem
COOKIE_SECURE=1
```

Node will serve HTTPS directly on the configured port. Do not use Caddy in this mode.

---

## Data & Migration

SQLite and original uploads are stored in `data/` (git-ignored). To migrate from an earlier AdvoHQ review portal:

1. Stop the old server.
2. Copy its `data/` folder into this project.
3. Start this server — it auto-migrates the schema (adds `firm_id` and `service` columns, re-indexes).

Old query-type requests become **Consult** requests; old document requests become **Review** requests. They are assigned to `orbit` (if that firm ID exists) or the first configured firm.

---

## Security Notes

- Reviewer API responses **never** include client identity, original filenames, or original file downloads.
- Clients can only retrieve their own requests.
- Sessions are HMAC-signed cookies (`HttpOnly`, `SameSite=Strict`); brute-force login is rate-limited.
- File writes use mode `0o600`; the `data/` directory uses `0o700`.
- All API responses carry `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
- Clients are advised to remove identifying details from submitted text.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js ≥ 22.13 (ESM, built-ins only) |
| Database | `node:sqlite` (built-in, WAL mode) |
| Auth | HMAC-SHA256 session cookies |
| AI | Google Gemini API (`gemini-3.5-flash-lite`) |
| File parsing | PDF.js (bundled), custom DOCX/TXT parsers |
| DOCX export | Custom `docx.mjs` builder |
| Reverse proxy | Caddy (optional) |
| Frontend | Vanilla HTML/CSS/JS (no framework) |

---

## License

Private. All rights reserved. This repository is not open for public contributions.

---

*AdvoHQ — legal services, delivered.*
