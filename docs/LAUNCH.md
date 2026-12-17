# Launch guide: staging, production, checklist

## Two copies of the site

| | Staging | Production |
|---|---|---|
| Purpose | Try changes safely, show drafts | The real site clients use |
| Address (example) | `staging.<your-domain>` | `<your-domain>` |
| `APP_ENV` | `staging` (hidden from Google) | `production` |
| Database | its own (never the production one) | its own, backed up nightly |
| Paynow | test mode (`PAYNOW_AUTH_EMAIL` set) | live integration, no auth email |
| Email | Resend with a test address, or empty (logged) | Resend with your verified domain |
| `CRON_SECRET`, `AUTH_SECRET` | its own values | its own values (never reuse) |

Same code, different `.env`. Flow: change → `npm test` + `npm run e2e` → deploy to staging → click through → deploy the same commit to production.

## What production needs (choices that cost money: you decide)

1. **Hosting** that runs Node.js 20+ and PostgreSQL 16, e.g. a small VPS, Railway, Render or Fly.io. Uploaded files need a persistent disk, or later a storage bucket.
2. **A domain** plus HTTPS (most hosts include free certificates).
3. **A scheduler** calling `GET /api/cron/jobs` every 5 minutes with `Authorization: Bearer <CRON_SECRET>`, or `npm run jobs:work` kept running.
4. **ClamAV** on the server (`apt install clamav-daemon`, free) with `CLAMAV_HOST=127.0.0.1`.
5. **Nightly backup** (`npm run backup` from cron), plus an off-site copy of `backups/`.
6. **An uptime monitor** (UptimeRobot free plan, for example) on `https://<your-domain>/api/health`.

## Launch checklist

### Business details (Admin → Settings)
- [ ] Business registration number and tax number (still placeholders, shown in the footer and on PDFs)
- [ ] Bank / EcoCash merchant details for "pay by transfer" (Payment instructions)
- [ ] Real exchange rates and tax per country (Admin → Rates)
- [ ] Rush price and extra-revision price, or keep them off
- [ ] Privacy policy: hosting provider + country, and how long unconverted enquiries are kept
- [ ] Have a lawyer read Terms, Privacy and Cookies (a one-off review)

### Accounts and keys (put in the server `.env` yourself, never in chat)
- [ ] `AUTH_SECRET`, `CRON_SECRET` (each: `openssl rand -base64 32`)
- [ ] `RESEND_API_KEY` + a verified sending domain; `EMAIL_FROM` on that domain
- [ ] `PAYNOW_INTEGRATION_ID` / `PAYNOW_INTEGRATION_KEY` (live). Test once with a $1 invoice, then remove `PAYNOW_AUTH_EMAIL`
- [ ] `APP_URL=https://<your-domain>` **at build time** (links in emails and the sitemap use it)
- [ ] `APP_ENV=production`, `CLAMAV_HOST`, optional `ALERT_EMAIL` / `ALERT_WEBHOOK_URL`

### First deploy
- [ ] `npm ci && npx prisma migrate deploy && npm run db:seed && npm run build && npm start`
- [ ] `npm run admin:create -- tawanagbosha@gmail.com "Your Name"`, then open the link and set up 2FA. Store the backup codes safely.
- [ ] `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-domain>/api/health` shows no warnings you don't expect
- [ ] Scheduler, backup cron and uptime monitor running
- [ ] `npm run backup && npm run backup:restore-test` passes on the server

### Smoke test on the live site (10 minutes)
- [ ] Phone: home → Get a quote → quote email arrives in your inbox (not spam)
- [ ] Accept your own test quote → welcome email → portal sign-in works
- [ ] Pay a $1 test invoice by EcoCash → receipt email + PDF
- [ ] Upload a file in the portal → it shows in Admin
- [ ] WhatsApp button opens a chat with +263 78 494 8555
- [ ] Google Search Console: add the site and submit `/sitemap.xml`

### After launch
- [ ] Replace portfolio, testimonial and client-logo placeholders only with real, approved work
- [ ] Watch Admin → Automation → Failed and the alert emails during week one
- [ ] Check backups weekly; run a restore test monthly
