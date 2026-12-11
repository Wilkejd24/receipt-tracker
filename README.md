# Receipts & Mileage

A personal, phone-first web app for ministry expenses and mileage reimbursement. Snap a receipt, let
Claude read it, file it under the right account, then print a packet (one receipt per page) or export
a spreadsheet. Log mileage and print a signed report. Your own database is the source of truth.

- **Capture** a receipt in seconds; the original photo/PDF is always kept untouched, plus a processed copy.
- **Learns per person**: suggestions improve for each user from their own choices, their most-used accounts, and (for new users) what others in the same role use. Only account numbers are shared between people, never receipts.
- **Claude reads** vendor, date, total, tax, tip and line items, and suggests an account. It learns from your choices.
- **Chart of accounts by year**: add a new year, import or replace it; older receipts keep their old names.
- **Print packet (PDF)**: US Letter, one expense per page, account number and name at the top, optional summary page.
- **CSV / XLSX** exports; every export is date-stamped.
- **Mileage**: type two addresses and the app works out the driving miles; quick add, frequent trips, rates by date range, report (PDF/CSV/XLSX).
- **Installs on your iPhone Home Screen** like an app.
- One-tap **backup** of everything.

Built for an organization: admins manage the chart of accounts, mileage rates and people; everyone has their own
email + password login and sees only their own receipts and trips.

---

## Where to run it

| Option | Good for |
|---|---|
| **Railway** (what the author uses) | Works from anywhere, HTTPS included, no computer to keep on. |
| **Docker Compose** on a computer/NAS you own | Everything stays at home; reach it with Tailscale or a tunnel. |

### Railway

1. Create a Railway project from this GitHub repo. It builds from the included `Dockerfile`.
2. **Attach a Volume** to the service with mount path `/data`. **This is essential**: Railway erases a
   service's files on every deploy unless they live on a volume. The app uses the volume automatically
   and shows a red warning on every screen if it can't find one.
3. Add these **Variables** (type values in Railway, never in chat or in the repo):
   - `SESSION_SECRET`: a long random string (32+ characters).
   - `APP_PASSWORD`: the one-time **setup code** you type on the first-run screen to create the first admin login. The app refuses to run on Railway without one.
   - `ANTHROPIC_API_KEY`: so Claude can read receipts (optional; you can type receipts by hand without it).
4. Under Settings → Networking, generate a domain. Open it on your phone.

### Docker Compose

```bash
cp .env.example .env
# edit .env: set SESSION_SECRET (openssl rand -hex 32); optionally APP_PASSWORD and ANTHROPIC_API_KEY
docker compose up -d --build
```

Open http://localhost:3000. Data lives in `./data` (database in `app.db`, receipts in `files/`).
Leave `APP_PASSWORD` empty only on a private network. Put it behind HTTPS if it is reachable from the internet.
The login cookie is Secure in production, so over plain HTTP (no HTTPS) set `COOKIE_SECURE=false` in `.env`, or sign-in won't stick.

## Install on your iPhone

1. Open the app's address in **Safari** (it must be Safari for this).
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open it from the Home Screen icon: it runs full screen with no browser bars.

The app needs a connection to save anything, with one exception: a receipt photo taken with no signal
waits in the browser (IndexedDB) and shows as "Queued" on Home until it uploads, automatically, when the
phone is back online or the app is next opened. Otherwise, offline you'll see a friendly "You're offline"
page. API responses, pages and exports are never cached on the phone.

## Environment variables

| Var | Purpose |
|---|---|
| `SESSION_SECRET` | 32+ character random string that signs the login cookie (required). |
| `APP_PASSWORD` | Setup code for the first-run screen (plain text or a bcrypt hash). Required on Railway. After setup, people sign in with their own email + password. |
| `COOKIE_SECURE` | Defaults to on in production (Secure cookie). Set `false` for plain-HTTP Docker Compose. |
| `DATA_DIR` | Data folder (`/data` in Docker). On Railway the attached volume's path is used automatically. |
| `ANTHROPIC_API_KEY` | Lets Claude read receipts and suggest accounts. |
| `PHOTON_URL`, `OSRM_URL`, `GEO_COUNTRIES`, `GEO_DEFAULT_NEAR` | Optional. Mileage uses free OpenStreetMap-based public services by default: `PHOTON_URL` (default `https://photon.komoot.io`) to find places as people type and to name where someone is ("Here", "Searching near Peoria, IL"), and `OSRM_URL` for driving miles. Point either at your own server; a self-hosted Photon is a config change. Each search is one Photon request with a 4-second limit and no retry, and each person may search 60 times a minute. `GEO_COUNTRIES` (comma list, default `us`) limits search results; `GEO_DEFAULT_NEAR` (`lat,lon`, default the church at 41.6445,-87.9328) is where searches center when no location, home or church address is known. |
| `ANTHROPIC_MODEL` | Optional. Defaults to `claude-sonnet-5-5`. |
| `EXTRACT_MOCK` | `1` = fake extraction for testing (no API calls). |
| `RESEND_API_KEY`, `EMAIL_FROM` | Optional. Turns on the **Email PDF** buttons for expense and mileage reports, sent through [Resend](https://resend.com). `EMAIL_FROM` must be on a domain you verified with Resend, e.g. `Receipts <receipts@yourchurch.org>`. Each person sets where their reports go under Settings → About you → "Email reports to", and gets a copy. |

## People and logins

- **First visit**: a setup screen asks for the `APP_PASSWORD` code, then your name, email and a password. Your existing
  receipts, trips and accounts become yours, and you are the first admin.
- **Add someone**: Settings → Organization → *Make invite link*, then send them the link (text, email, anything).
  It works once and expires in 7 days. They choose their name and password.
- **Forgot password**: an admin taps *Reset password* next to the person and sends them the one-time link (24 hours).
- **Roles**: *Admin* can manage accounts, mileage rates, people, backup and status. *User* logs their own receipts and mileage.
- Turning someone off signs them out everywhere. There is always at least one active admin.
- Emailing links automatically can be added later; for now an admin copies and sends them.

## Using it

- **Add a receipt**: the **+** button in the bottom bar (on every tab) → take a photo, or choose a photo/PDF. Check what Claude filled in (low-confidence
  fields are highlighted), pick the account, Save. Splits across accounts are supported.
- **Chart of accounts**: Settings → Chart of accounts. Each year has its own chart. For a new year: *Add year*
  (copy last year's, or start empty), then *Import* a CSV in **Replace** mode to rename/add/retire accounts
  (a preview shows exactly what will change; nothing is ever deleted, only retired). Receipts are matched to
  the chart for their date; suggestions carry over by account number.
- **Hand in**: Home → *Hand in now*, or the *Hand in* bar on Expenses. Tick what to hand in (receipts with no
  account start unticked and can get one there) and tap *Create PDF*; they're then marked handed in, with an
  undo. *More options* has the summary page, order, email, CSV and XLSX. Exports record the date they were generated.
- **Filters**: Expenses has tabs for To hand in / Handed in / Paid back, plus Filters (date, account, vendor,
  status, amount, payment method; save any filter). *Update all…* marks the whole list or downloads it as CSV/XLSX.
- **Mileage**: Mileage tab. Enter one-way miles (Round trip doubles them). Set the rate in
  Settings → Mileage rate, by date range. Money is rounded once, on the total. The app reminds you to re-check
  the IRS rate every December/January and on the schedule you choose (1, 3 or 6 months), because the IRS can
  change it mid-year. Trips with no rate for their date are flagged and left out of the dollar total.
- **Status**: Settings shows whether Claude is connected, where data is stored, and how much is saved.

## Backups and restoring

**Make a backup** (admins only; it contains everyone's data) often (the app nudges you after 30 days): Settings → **Download backup**. You get
`receipts-backup-YYYY-MM-DD.zip` containing:

- `app.db`: a consistent snapshot of the whole database (safe to take while the app is in use)
- `files/`: every receipt, originals included
- `BACKUP-INFO.txt`

Save the zip somewhere other than the server (Files, iCloud Drive, your computer).

**Restore** (to rebuild after a mistake or move to a new server):

1. Stop the app.
2. In the data folder (`./data` for Docker Compose, the volume at `/data` on Railway), delete `app.db`,
   `app.db-wal`, `app.db-shm` and the `files/` folder, or move them aside.
3. Unzip the backup into that folder, so `app.db` and `files/` sit directly inside it.
4. Start the app. Database updates apply automatically.

On Docker Compose this is just file copying. On Railway you need shell access to the service's volume
(Railway CLI: `railway ssh`); if that's awkward for you, an in-app restore can be added.

**Automatic copies before updates.** When an update changes the database, the app first saves a copy of
it to `backups/pre-migrate-<date and time>.db` in the data folder and keeps the newest 3. These hold the
database only, not receipt files. If an update damages data: redeploy the previous version (otherwise it
runs the same change again), stop the app, replace `app.db` with the copy (deleting `app.db-wal` and
`app.db-shm`), then start it. If that copy can't be written (for example, the disk is full), the app
refuses to start rather than change the database unprotected; free some space and it starts normally.

## Updating

Docker Compose: `git pull && docker compose up -d --build`. Railway: it redeploys when the repo changes.
Database migrations run automatically at start, after a safety copy (see above); your data is kept as long as it is on the volume/data folder.

**Railway waits for the checks.** Every pull request and push to `main` runs the GitHub Actions check in
`.github/workflows/ci.yml` (tests, typecheck, lint, and a check that the database migrations match the
code). Turn on **Wait for CI** in the Railway service's Settings (under Source / deploy triggers) once, so
Railway only deploys a commit whose check passed. With it on, a red check on a `main` commit means that version was not deployed.

## Monitoring

**Railway checks the app is healthy.** `railway.json` sets the service's healthcheck path to `/api/health`,
which answers only when the app is running and can read its database. Railway waits for it before switching
to a new version, so a deploy that can't start keeps the old version running. It does not watch the app after that.

**An outside monitor emails you when the app is down.** Set this up once:
1. Create a free account with an uptime monitoring service (for example UptimeRobot or Better Stack).
2. Add an HTTP(S) monitor for `https://<your app's address>/api/health`, checking every 5 minutes, with
   alerts sent to your email.
3. Test it: in Railway, remove the service's active deployment (or pause the service), wait for the email,
   then redeploy.

**Settings warns before the disk fills.** Admins see the data volume's free space in the Status card in
Settings, with a warning once less than 20% is free. Download a backup, then make the volume larger in Railway.

## Check the client address on Railway

The sign-in and upload limits key on the caller's address, taken from the right-most `X-Forwarded-For` value.
That is only safe if Railway's proxy adds the real address itself. Check it once on the live app:

1. Send a sign-in with a forged header:
   `curl -i -X POST https://<app>/api/auth/login -H 'X-Forwarded-For: 9.9.9.9' -H 'content-type: application/json' -d '{"email":"nobody@example.com","password":"x"}'`
2. In Railway's logs, find the `[security] login_failed ip=... email=nobody@example.com` line and read `ip=`.
3. If it is your real address, the forged value was ignored and nothing needs to change. If it shows `9.9.9.9`,
   Railway passes the header through unchanged and `clientIp` in `src/lib/ratelimit.ts` must change.

Security events (failed sign-ins, recovery attempts, role changes, backup downloads) appear in the same logs
as one `[security] ...` line each.

## Troubleshooting

- **"Your data is not being saved" banner**: on Railway, attach a Volume at `/data` (see above).
- **"Couldn't read this receipt automatically"**: the message includes the reason. No API key is the usual cause;
  you can always fill the fields in by hand.
- **Can't log in on Railway**: set `APP_PASSWORD` and `SESSION_SECRET`.
- **PDF packet doesn't open on the iPhone**: open it from Safari (not inside another app's browser), then Share → Print or Save to Files.

## Development

```bash
npm install
cp .env.example .env   # then: set -a; source .env; set +a   (or export the vars)
npm run dev
npm test && npm run typecheck && npm run lint
```

Icons are generated by `node scripts/make-icons.mjs`. Tests need `poppler-utils` (`pdftoppm`, `pdftotext`, `pdfinfo`).

Stack: Next.js 15 (App Router), TypeScript, Tailwind, SQLite (better-sqlite3 + Drizzle), sharp, pdf-lib, exceljs.
