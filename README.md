# Receipts & Mileage

Personal ministry expense and mileage tracker. SQLite is the source of truth; everything (database and
receipt images) lives in one `data/` folder. Google Sheets sync is optional (Phase 7).

## Run with Docker Compose

```bash
cp .env.example .env
# edit .env: set SESSION_SECRET (openssl rand -hex 32); optionally APP_PASSWORD
docker compose up -d --build
```

Open http://localhost:3000 (or the server's address). Data is stored in `./data`.

## Environment variables

| Var | Purpose |
|---|---|
| `APP_PASSWORD` | Login password (plain or bcrypt hash). **Empty = no login** — only use on a private network/VPN. |
| `SESSION_SECRET` | 32+ char random string that signs the session cookie (required). |
| `COOKIE_SECURE` | `true` when served over HTTPS. |
| `DATA_DIR` | Data folder (`/data` in Docker). |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Receipt extraction (Phase 2). Model defaults to `claude-sonnet-5-5`. |

## Backups and updates

Stop nothing needed for a simple copy: the database uses WAL, so copy the whole `data/` folder
(a one-click zip backup arrives in Phase 6). To update: `git pull && docker compose up -d --build`;
database migrations run automatically at start.

## Development

```bash
npm install
cp .env.example .env   # then: set -a; source .env; set +a   (or export the vars)
npm run dev
npm test && npm run typecheck && npm run lint
```
