# AdvoHQ Marketplace

Browse firms, select **Review**, **Draft**, or **Consult**, and send a request to that firm. Reviewers open the firm's Inbox, use Gemini or edit directly, and send the finished response to the client's Requests dashboard. Review and Draft return a Word document. Consult returns a written reply. The directory shows listed prices and turnaround times. Payments, email and appointment scheduling are outside this build.

## Run on your Mac

Use Node.js 22.13 or newer. There are no packages to install.

```sh
unzip AdvoHQ_Marketplace_Portal.zip -d advohq-marketplace-portal
cd advohq-marketplace-portal
cp .env.example .env
open -e .env
```

Set `GEMINI_API_KEY` to your Google AI Studio key. If you already have a portal `.env`, copy its values to this project. Keep `DEMO_MODE=1` to try both roles locally. Save the file and run:

```sh
npm start
```

Open <http://127.0.0.1:3000>. If the earlier server is using port 3000, stop it with Ctrl+C or start this one with `PORT=3001 npm start` and open <http://127.0.0.1:3001>. The Directory is at `/` and both role dashboards are at `/workspace`. In demo mode, the reviewer dropdown lets you see each firm's own queue. Submitting a request makes that firm the default when you switch to Reviewer view.

## Accounts and firms

For separate sessions, set `DEMO_MODE=0` and populate `PORTAL_ACCOUNTS_JSON` as shown in `.env.example`. Client accounts use `role: "client"`. Reviewer accounts use `role: "reviewer"` and their firm's `firmId`. Usernames must be unique and passwords must have at least 12 characters. Generate the `SESSION_SECRET` with `openssl rand -hex 32`, or reuse the secret you generated for the previous portal.

Provide your own catalog in `PORTAL_FIRMS_JSON`. Each entry has `id`, `name`, `monogram`, `brief`, `fields`, and `review`, `draft`, and `consult` pairs containing price in INR and turnaround text. See the example in `.env.example`. Use stable IDs for firms with existing requests. The configured catalog is served by the same backend that validates and routes requests.

A reviewer can open submissions assigned to their firm. The reviewer API omits client identity, original filenames and original file downloads. The client can only open their own requests and receives the final reply after the reviewer explicitly sends it. The client should remove identifying details from submitted text and instructions.

## HTTPS with your domain

Both pages call relative `/api/…` URLs. One server and one origin handle frontend, API, cookies and downloads, whether over local HTTP or HTTPS.

On a server you control, point your domain at the server and make ports 80 and 443 available to Caddy. Keep Node bound to `127.0.0.1:3000`. Set `DEMO_MODE=0` and `COOKIE_SECURE=1` in `.env`, configure accounts and the catalog, and start Node. From the project folder, run Caddy with the included config:

```sh
ADVOHQ_DOMAIN=portal.yourdomain.com caddy run --config Caddyfile --adapter caddyfile
```

Caddy terminates HTTPS and proxies requests to Node. [Caddy reverse proxy setup](https://caddyserver.com/docs/quick-starts/reverse-proxy). If you already manage certificates directly, set both `TLS_KEY_FILE` and `TLS_CERT_FILE` in `.env` and Node will serve HTTPS at the configured port. Use either Caddy with the regular HTTP listener behind it, or direct TLS.

## Storage and file handling

SQLite and original uploads live in the project's `data/` folder. To bring over the earlier review portal's requests, stop that server and copy its complete `data/` folder into this project before starting. Existing records are assigned to Orbit Legal when that ID exists, or the first configured firm. Old queries become Consult requests and old documents become Review requests. The marketplace's original browser-only demo orders remain with that separate demo.

Reviewers work with extracted text. PDF, DOCX, TXT and Markdown files up to 15 MB are supported. Scanned documents require OCR or pasted text. Word/PDF layout, comments, and tracked changes are outside the text editor. Clicking **Generate** sends relevant submission text and reviewer instructions to the Gemini API. Gemini is optional for manual reviewing, drafting and replies.
