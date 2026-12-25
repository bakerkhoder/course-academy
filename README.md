# Course Platform: private video academy

A private course website, similar in spirit to Udemy but just for you: customers buy courses with **Whish** or a **one-time access code**, then watch lessons hosted on **YouTube (unlisted)**. Admins and employees manage everything from the **Studio**.

```
whish-course-frontend/   React 19 + Vite, React Router, TanStack Query, Recharts, CSS 3D hero (no WebGL library)
whish-course-server/     Node 22 + Express 5, SQLite (built-in node:sqlite), zod validation
deploy/                  Caddy (automatic HTTPS) + backup script
docs/                    User-Guide.pdf for customers/staff/admins (source: guide.html; rebuild with `npm run guide:pdf`)
Dockerfile, docker-compose.yml
```

## Why this stack

| Need | Choice | Why |
|---|---|---|
| Cheap hosting (~$100/yr) | **One small VPS** running one Docker container + Caddy | Fixed price, no per-request billing surprises, no cold starts |
| SQL database | **SQLite** (Node's built-in `node:sqlite`, WAL mode) | Real SQL with transactions and foreign keys, zero cost, one file to back up. Handles thousands of users easily on one server |
| Video hosting | **YouTube, unlisted** | Free unlimited storage and adaptive streaming to every device |
| Frontend | **React + Vite SPA** served by the same Express process | One deployable, same-origin cookies (no CORS), static files cached for a year |

## Features by role

**Customer.** Browse/search the catalog and watch free preview lessons. Pay with Whish or redeem an access code. Watch lessons in a player that keeps each video's recorded shape (vertical phone videos stay vertical). Resume where you left off, track progress, review courses, and see "My learning".

**Employee.** Create courses, add lessons by pasting a YouTube link or uploading a file (goes to YouTube automatically), reorder and edit lessons, and send a course to the admin for review. Employees can only edit their own courses and cannot publish.

**Admin.** Everything employees can do, plus:
- Publish courses.
- Use the analytics dashboard: revenue, enrollments, conversion, active learners, per-course performance, and where students stop watching.
- Create and track access codes.
- See payments and re-check pending ones with Whish.
- Manage users (roles, disable, reset forgotten passwords, grant/revoke courses).
- Connect the YouTube channel, and read the activity log.

## Run it locally

Requires **Node.js 22.13 or newer**.

```bash
npm run setup          # install server + frontend packages
npm run seed           # demo data (see logins below)
npm run dev            # API on :5000 + website on http://localhost:5173
npm test               # API integration tests
```

`whish-course-server/.env` holds the settings (copy from `.env.example`; generate the two secrets with the command in that file).

Demo logins (local only, never in production):

| Role | Email | Password |
|---|---|---|
| Admin | admin@demo.local | Admin12345! |
| Employee | coach@demo.local | Coach12345! |
| Customer | student@demo.local | Student12345! |

Create the real admin on any environment:

```bash
cd whish-course-server
npm run create-admin -- you@yourdomain.com "Your Name" "a-long-strong-password"
```

Remove all demo data (a backup is written first): `npm run clear-data -- --yes`.
How to open the database, its tables and relationships: [docs/DATABASE.md](docs/DATABASE.md).

## Buying without an account, and the device limit

- **No sign-up needed to buy.** A visitor who clicks *Pay with Whish*, *Enroll* or redeems a code is asked only for name, email, an optional phone and an optional "send me news" tick. They are signed in on that device straight away and can add a password later in **Account** to watch on other devices. An email that already has an account must sign in instead, so nobody can get into someone else's courses by typing their email.
- **Contacts for later:** Studio → Users shows who agreed to receive news, filters them, and exports name / email / phone / consent as CSV. People can switch news off in Account at any time.
- **Device limit:** a customer account can be signed in on `MAX_DEVICES` devices at once (set in `whish-course-server/.env`, default **2**). Signing in on another device signs out the one used least recently, which makes sharing an account impractical. Students see and sign out their devices in Account; admins see each person's devices and can sign them out everywhere (Studio → Users). Staff accounts are not limited.

## Languages (English / Arabic)

The whole site — customer pages, Studio and server messages — is available in **English and Arabic** with a full right-to-left layout. Visitors switch with the **EN / ع** button in the top bar; the choice is remembered, and Arabic-language browsers start in Arabic.

- Translations live in `whish-course-frontend/src/i18n/ar/*.js`. The English text is the key: in code write `t('Browse courses')`, then add `'Browse courses': 'تصفح الدورات'` to a dictionary file.
- `npm run i18n:check` lists any text that has no Arabic yet (run it after adding UI text).
- Course titles, descriptions and lessons are shown exactly as you write them, so write them in the language your students read (Arabic text displays right-to-left automatically).

## Payments

### Whish

`WHISH_MODE` controls payments:

- `mock` (default): a built-in simulator page. No real money; use it for demos and development.
- `sandbox`: the Whish test environment, using the test credentials Whish emails you.
- `production`: live payments.

How it works: the server creates the checkout with the price **from the database**, then sends the customer to the Whish page. When they come back (or Whish calls our callback URL), the server **asks Whish directly** for the payment status before granting access. Redirect URLs and callback bodies are never trusted, and credentials never reach the browser. Admins can re-check any pending payment.

The adapter lives in a single file, [whish-course-server/src/lib/whish.js](whish-course-server/src/lib/whish.js). Its request format follows the Whish Pay API (`/payment/whish` and `/payment/collect/status`). **Compare it with the API booklet Whish sends you during onboarding** and adjust only that file if anything differs. The onboarding steps are in [wish-merchant-steps.txt](wish-merchant-steps.txt).

### Access codes (no Whish account needed)

1. The customer sends money (Whish transfer, cash, bank…).
2. The admin opens **Studio → Access codes → Create codes**, adds a note ("Karim, ref 4471"), and copies or WhatsApps the code.
3. The customer opens **/redeem** and enters the code. The course unlocks for that account.

Each code works **once**: the redeem is atomic, so two simultaneous attempts cannot both succeed. Codes are ~64-bit random (`K7QM-3XPA-W9TD`, with no confusable characters), and redemption is rate-limited. Redeemed codes count as revenue on the dashboard.

## Videos

**Recommended: paste a link.** Upload on YouTube with visibility **Unlisted** (not Private) and embedding allowed, then paste the link in the Studio. Watch, youtu.be, Shorts, embed and live links all work. The Studio fetches the title and thumbnail automatically. Once your channel is connected (Studio → Settings), it also reads each video's **real shape** (vertical phone videos come out 9:16), **length** and **privacy** from YouTube. It warns if a video is Public (anyone can find it) or Private (won't play on the site). For videos on other channels, check the shape and pick 9:16 by hand for vertical videos.

**Optional: upload a file from the Studio.** The browser reads the file's real dimensions (phone rotation included), then the server streams the file to your channel as Unlisted. To enable it:

1. In Google Cloud Console, create a project, enable **YouTube Data API v3**, and create an **OAuth client (Web application)**.
2. Add the redirect URI `https://YOUR-DOMAIN/api/admin/youtube/oauth/callback`.
3. Set `YOUTUBE_CLIENT_ID` and `YOUTUBE_CLIENT_SECRET`, then click **Studio → Settings → Connect YouTube channel**.
4. ⚠️ Google locks videos uploaded through an **unaudited** API project to *Private*, and private videos won't play on the site. Request the free *YouTube API Services audit* for your project. Until it is approved, upload on youtube.com and paste the link.
5. Quota: about 6 uploads per day on the default quota.

**Protection, honestly.** Lesson video IDs are only sent to signed-in, enrolled users (or for preview lessons). The player shows a moving watermark with the viewer's email to discourage screen recording. But an unlisted YouTube video can still be shared by someone who digs out its ID. That is the trade-off for free hosting. If that ever matters, switch to a paid private host such as Bunny Stream (about $1/month for small catalogs). Only the player component and the lesson's video ID field would change.

## Deploy (about $75–100 per year)

**Automatic deploys:** work on the `enhancements` branch; merging into `main` runs the checks and deploys. Setup: [docs/CI-CD.md](docs/CI-CD.md).

**Cheapest options first (demo from your PC, or Google Cloud e2-micro 24/7 for $0–4/month): see [DEPLOY.md](DEPLOY.md).** The steps below are the paid-server version.

| Item | Example | Approx. cost |
|---|---|---|
| VPS, 2 vCPU / 4 GB | Hetzner CX22 or DigitalOcean Basic | $50–75 / year |
| Domain | any registrar (.com) | $10–15 / year |
| Off-site backups | Cloudflare R2 or Backblaze B2 free tier | $0 |
| HTTPS certificate | Caddy + Let's Encrypt | $0 |
| Video hosting | YouTube | $0 |

*Prices are approximate; check the providers' current pricing.*

Steps on a fresh Ubuntu server:

```bash
# 1. Install Docker
curl -fsSL https://get.docker.com | sh

# 2. Get the code
git clone <your-repo> /opt/academy && cd /opt/academy

# 3. Configure
cp whish-course-server/.env.example whish-course-server/.env
nano whish-course-server/.env        # secrets, WHISH_*, YOUTUBE_* (PUBLIC_URL is set from DOMAIN)
echo "DOMAIN=academy.example.com" > .env
echo "SITE_NAME=My Academy" >> .env

# 4. Point the domain's A record to the server IP, then start
docker compose up -d --build

# 5. Create your admin
docker compose exec app node --disable-warning=ExperimentalWarning src/cli/create-admin.js you@example.com "Your Name" "strong-password"

# 6. Daily backups (keeps 30 locally; copies off-site if rclone remote "offsite" exists)
chmod +x deploy/backup.sh
(crontab -l; echo "15 3 * * * /opt/academy/deploy/backup.sh >> /var/log/academy-backup.log 2>&1") | crontab -
```

To update, run `git pull && docker compose up -d --build`. Database migrations run automatically on start.

To restore a backup, stop the app, copy the backup file over `/data/app.db` in the `app-data` volume, then start it again.

## Security checklist (built in)

- Passwords hashed with bcrypt (cost 12). Login and register are rate-limited, and unknown emails take as long as wrong passwords.
- Session in an **httpOnly, SameSite=Lax, Secure** cookie (JWT). Every request reloads the user, so a role change or disabled account takes effect immediately. Password change signs out other devices.
- CSRF protection: SameSite cookies plus an Origin check on every state-changing API call.
- Helmet security headers and a strict Content-Security-Policy (only YouTube is allowed to frame or script).
- All input validated with zod, and all SQL parameterized.
- Prices are never taken from the browser. Payment access is granted only after server-to-server verification, inside a transaction, exactly once.
- Role checks on the server for every Studio/Admin endpoint (the UI hiding buttons is not the security).
- A course that customers own cannot be deleted, only archived.
- Activity log of staff actions. YouTube refresh token stored AES-256-GCM encrypted.
- An account locks for 15 minutes after 8 wrong passwords (protects against attacks spread over many IPs).
- Uploaded images are checked by their real file signature, not the type the browser claims.
- Production refuses to start with missing, short or placeholder `JWT_SECRET` / `ENCRYPTION_KEY`.
- Docker: the app runs as non-root on a read-only filesystem with all Linux capabilities dropped, memory and process limits, and size-capped logs. Only Caddy (80/443) is exposed.
- The database is never exposed to the internet; the optional viewer listens on 127.0.0.1 behind an SSH tunnel and a password ([docs/DATABASE.md](docs/DATABASE.md)).
- Server-side checklist (2-step verification, SSH restricted to Google IAP, automatic updates, file permissions): [DEPLOY.md → Security checklist](DEPLOY.md#security-checklist-do-these-once-before-inviting-customers).

## Project structure (server)

```
src/
  app.js            Express app: security middleware, routes, static hosting
  config.js         All settings from environment variables
  db/               SQLite connection + versioned migrations
  lib/              auth, validation, whish, youtube, crypto, audit
  routes/
    auth.js         register / login / logout / profile
    courses.js      public catalog, course page, reviews, view tracking
    learn.js        lesson playback (access-checked), progress, my courses
    payments.js     Whish checkout, status, callback; access-code redeem
    studio.js       course and lesson management, uploads, YouTube connect
    admin.js        users, codes, payments, analytics, audit
  seed.js           demo data
  cli/              create-admin, backup, clear-data
test/api.test.js    integration tests for the security-critical flows
```
