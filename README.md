# Showbiz Studios (Showbiz Creative Agency)

Website + business system: public site, client portal, admin portal, automated enquiry → quote → project → invoice workflow.

## MVP (start here)
The site runs in **MVP mode** by default (`SITE_MODE=mvp`): only what's real is shown, and paid extras switch on when their keys are added. What's in, what's hidden, costs and the 8 go-live steps: [`docs/MVP.md`](docs/MVP.md). **Put it online:** [`docs/RAILWAY.md`](docs/RAILWAY.md) (works from a phone). Admin → **Launch status** shows what's still needed.

## Stack
Next.js 16 (App Router) + TypeScript · PostgreSQL + Prisma 6 · Tailwind 4 · Vitest · Zod (env validation).

## Run locally
```bash
cp .env.example .env          # then fill AUTH_SECRET
npm install
npm run db:migrate            # creates tables
npm run db:seed               # services + PLACEHOLDER rates + settings
npm run dev                   # http://localhost:3000
```
Checks: `npm test` · `npm run lint` · `npm run typecheck`.

## Folder structure
```
prisma/
  schema.prisma        all tables
  seed.ts              services, placeholder rates, settings
  migrations/
public/brand/          logo variants (blue)
src/
  app/                 routes: (site)/, portal/, admin/, api/   (built from Stage 3)
  components/ui/       design-system components (see /styleguide)
  config/
    site.ts            contact details, WhatsApp link
    locale.ts          currencies, countries, languages
  lib/
    db.ts              Prisma client
    env.ts             validated env vars
    ids.ts             SBZ-YYYY-0001 generator (+ quote/project/invoice numbers)
  styles/tokens.css    brand colours
tests/
```

## Key rules
- **Prices** live only in the `rates` + `settings` tables (editable in admin, Stage 4/7). Seeded rates are FAKE (`isPlaceholder = true`, $99.99).
- **Money** = integer cents + currency code. USD is base.
- **IDs**: `SBZ-YYYY-0001` via atomic Postgres upsert, inside the same transaction as the insert. Tested for 50 concurrent requests and rollback.
- **Soft delete**: `deletedAt` on every main table.
- **Secrets** in `.env` only (gitignored).

## Brand: "Blue on Blue"
| Role | Token | Hex | Contrast on midnight |
|---|---|---|---|
| Page bg | `--sbz-midnight` | #06122E | |
| Alt section bg | `--sbz-navy` | #0A1F4D | |
| Cards | `--sbz-royal` | #13317A | |
| H1 | `--sbz-h1` (ice) | #D6E6FF | 14.7:1 |
| H2 | `--sbz-h2` (sky) | #8DBBFF | 9.4:1 |
| H3 / accent | `--sbz-h3` (electric) | #3D7BFF | 4.8:1 (large text/buttons) |
| Body | `--sbz-text` (mist) | #F2F7FF | 17.2:1 |

Logos in `public/brand/`: `logo-ice-knockout` (default, letters show the page blue), `logo-electric-knockout`, `logo-ice-navy` and `logo-electric-midnight` (solid letters, any background), `logo-original-white`.

### Design system (Stage 2)
- Live reference: **`/styleguide`**.
- Fonts: **Fraunces** (headlines) + **Montserrat** (body), both free for commercial use (SIL OFL).
- Section themes: `<Section theme="sports" | "fashion" | "corporate">`. Same blues, different personality.
- Placeholders (missing photos, email, registration no.) show in **amber** so they can't slip into launch unnoticed.
- Client components must import UI pieces from their own files, not `@/components/ui` (the index includes server-only Footer).

### Public website (Stage 3)
- Copy: `src/content/site-content.ts`. Contact details: `src/config/site.ts`.
- Prices: only from the database (`rates`, `settings`); public reads are cached for an hour and tagged `rates`, `settings`, `portfolio` for instant refresh from admin later.
- Enquiries land in the `enquiries` table (admin inbox comes in Stage 7; emails in Stage 8).
- Tested at 360px and 1440px: no horizontal scroll, one H1 per page, WhatsApp link on every page.

### Rates & quotes (Stage 4)
- **Edit prices at `/admin/rates`** (studio login, see Stage 7).
- Engine: `src/lib/pricing/engine.ts` (tests in `tests/pricing.test.ts`). The browser only sends *what* was chosen; the server reprices from the database.
- Exchange rates and tax are **placeholders** until you set them in admin (flagged to clients as provisional).
- A service with no active price shows as "priced on request"; requests for those become enquiries.
- Quotes: `/quote/<token>` (private link) and `/quote/<token>/pdf`.
- Database changes: never run `prisma migrate reset` on real data. Generate migrations with `prisma migrate dev` (interactive) or `prisma migrate diff`.

### Client onboarding (Stage 5)
- **Two ways in:** a visitor accepts their quote at `/quote/<token>` (tick the terms box) → client created instantly; or you approve a lead at `/admin/leads`.
- **Client IDs:** `SBZ-YYYY-0001`, never reused, safe under simultaneous sign-ups.
- **Duplicates:** matched by email (any case) then phone (any format: `077 123 4567` = `+263 77 123 4567`). A match links to the existing client and only fills in blanks; nothing is overwritten. Admin sees "Possible existing client" before approving.
- **Welcome email:** client ID + a set-up link (valid 7 days, works once). Sent once per client (outbox in `email_outbox`); resend from `/admin/clients`.
- **Client portal:** `/portal/login` emails a sign-in link (20 min, works once, max 5/hour, same reply whether or not the email exists). Links open a "Continue" page first so email scanners can't use them up. Sessions last 30 days. Only hashes of links/sessions are stored.
- **Email setup:** without `RESEND_API_KEY` emails are printed to the server log (dev). See `.env.example`.
- Consent time + privacy-policy version are copied from the enquiry onto the client.

### Client portal (Stage 6)
- **Try it:** `npm run db:demo` creates a clearly marked [DEMO] client with 2 projects and prints a sign-in link. `npm run db:demo -- --remove` deletes it all. Never run it on the live database.
- **Pages:** `/portal` dashboard (projects, current stage, next action, balance due, unread messages) · `/portal/projects/<code>` (stage tracker, guided brief, designs to approve / request changes, revision counter, final files, references upload, threaded messages, review) · `/portal/billing` (quotes, invoices with PDF, payments) · `/portal/new` (request a project → lands in `/admin/leads`) · `/portal/security` (password, two-step sign-in, sign out everywhere).
- **Sign-in:** email link (default) or password; optional two-step sign-in with any authenticator app + 10 one-time backup codes. 5 wrong tries → 15-minute pause. Forgot-password links work once, expire in 30 min and sign out every other device. Two-step sign-in is still asked after a reset.
- **Privacy rule:** every portal read/write lives in `src/lib/portal/data.ts` / `mutations.ts` and is filtered by the signed-in client. Another client's project, file or invoice is simply "not found". Proven by `tests/portal-isolation.test.ts`.
- **Files:** stored privately in `STORAGE_DIR` (default `./storage`, git-ignored), only served through an access-checked route. Uploads: max 10 files × 20 MB; type checked from the file's bytes (a renamed .exe is refused); SVG/HTML refused. Final files unlock only when a balance invoice exists and everything is paid (or the project is marked PAID).
- **Brief questions:** edit `src/content/briefs.ts` (e.g. kit colours and sponsors for a rugby club).
- **Studio emails:** new message, brief, change request, upload, review and project request each email the studio address (once).
- **Studio side:** see Stage 7. Online payment arrives in Stage 9.

### Admin portal (Stage 7)
- **First login:** `npm run admin:create -- you@example.com "Your Name"` prints a one-time link (24 h). Open it, choose a password (14+ characters) and scan the QR code with an authenticator app (Google Authenticator, Authy, 1Password…). Save the 10 backup codes. Lost access? Run the command again: it resets the login and signs out every device.
- **Security:** two-step sign-in is mandatory. Signed out after 30 minutes idle and after 12 hours. 5 wrong passwords → 15-minute pause. Admin and client sessions are separate cookies and can never be swapped. Every admin page re-checks the session; `/admin` is `noindex` and can't be framed. Every change is written to the audit log (`/admin/audit`) with who, what and IP.
- **Pages:** Dashboard (new enquiries, quotes awaiting reply, active projects, overdue invoices/deadlines/stages, revenue this month, outstanding balances) · Pipeline (Lead → Quoted → Deposit paid → In progress → Revisions → Delivered → Paid) · Leads · Clients (search by name, email, SBZ ID, phone, company; filter by tag/industry/country; profile with notes, tags, history) · Projects (create from an accepted quote: 6 stages + draft deposit invoice; stage status + due dates, deadline, proofs/finals upload, replies that email the client, revision status, internal notes, draft balance invoice) · Invoices (create, send/remind by email, record cash/bank/EcoCash payments incl. part payments, void, CSV export of invoices or payments) · Reports (revenue by industry/country/service in USD, lead sources, lead→client and quote acceptance rates, any date range) · Portfolio · Testimonials · Rates · Settings · Audit log.
- **Money rules:** a full deposit moves the project to *Deposit paid*; when everything billed (incl. a balance invoice) is paid on a delivered project it becomes *Paid* and the client's final files unlock. Invoices with money on them can't be voided. Revenue = money actually received.
- **Settings:** phone, WhatsApp, email, address, registration and tax numbers, payment instructions (printed on invoices) and the wording of each email. Saved values appear on the website, PDFs and emails immediately. `[LIKE_THIS]` values show as placeholders.
- **Portfolio / testimonials:** an item only goes live when ticked *published* **and** *client approved*. A review can only be shown if the client agreed to publish it; its words are never edited. Until there are real ones the site shows marked placeholders.
- **CSV exports** open in Excel/Sheets/Xero/QuickBooks; cells that look like formulas are neutralised.
- **Later:** team members with roles (designer, account manager).


### Automation (Stage 8)
- **What runs by itself** (switch each on/off in *Admin → Automation*):
  1. New enquiry/quote → auto-reply to the client (with quote link + WhatsApp link) and an alert to the studio.
  2. Quote sent → reminders after 2 and 5 days (editable), then it expires and the client is told. With 3-day validity the day-5 reminder is skipped.
  3. Quote accepted → client + SBZ ID, project with 6 stages, deposit invoice emailed with the portal payment link.
  4. Deposit paid → brief form opens (locked before), client asked to fill it, studio told.
  5. Stage becomes active → the client gets an update.
  6. Last included revision used → client offered an extra round at the *Extra revision* price in Rates; beyond the limit → extra invoice. (Off until that rate has a price and is active.)
  7. Delivered → final (balance) invoice; files unlock when paid; review request 7 days later.
  8. Overdue invoice → 3 polite reminders (1, 7, 14 days after due), email + WhatsApp.
  9. Weekly digest (Monday 08:00 Harare): pipeline, money in, money owed, stuck projects.
- **Safe by design:** every job has a unique key, so the same event never sends twice; each run is logged on the Automation page with its result. Failures retry after 1, 5, 30 and 120 minutes, then show under *Failed* with a Retry button. Handlers re-check the facts when they run (a reminder for a paid invoice is skipped).
- **Email wording** for every automated email is editable in *Settings → Email wording*.
- **WhatsApp:** messages are saved as prefilled click-to-chat links under *Automation → WhatsApp to send* (free; one tap). The code has a provider interface, so the WhatsApp Business API can be plugged in later without a rewrite. It's paid, so it stays off until you approve it.
- **Running timed jobs:** instant jobs run straight after the click that caused them. Timed ones (reminders, expiry, digest) need one of:
  - a scheduler calling `GET /api/cron/jobs` with `Authorization: Bearer $CRON_SECRET` every 5 minutes (most hosts have a free cron), or
  - `npm run jobs:work` running on the server (`-- --once` for a single pass).
  Without either, use *Run due jobs now* on the Automation page.

### Payments (Stage 9)
- **How clients pay** (*Portal → Billing → Pay*, also linked from every invoice email):
  - **EcoCash / OneMoney:** client types their number, approves on their phone, page confirms by itself.
  - **Card (Visa/Mastercard), via Paynow's secure page.** Card details never touch this site.
  - **Bank transfer / cash / send-money:** client uploads proof (photo or PDF). You approve or reject it in *Admin → Invoices*; a rejected one needs a reason, which is emailed to the client.
- **Deposit + balance:** comes from the rates config (50% deposit, balance on delivery). The final files unlock when the balance is paid.
- **Fees:** the client pays the provider fee, added on top at checkout (defaults: mobile 2.5%, card 3.5% + 50c). You can change them in *Admin → Rates → Online payment fees* (max 20%).
- **Receipts:** every confirmed payment gets a number (RCT-YYYY-NNNN), a PDF and an email. Both client and admin can download it.
- **Manual payments:** *Mark as paid* in Admin → Invoices, with an optional proof file.
- **Currencies:** prices display in any currency. Online payment is USD only for now (Paynow's USD account); other currencies are paid by transfer plus proof.
- **Safety:** webhooks check Paynow's hash, then re-ask Paynow for the real status before anything is marked paid. Each payment is settled exactly once, an amount mismatch is refused, and no card data is stored.
- **Setting up Paynow** (do this yourself, never send keys in chat):
  1. Create a merchant account at paynow.co.zw and add an *Integration*. You get an Integration ID and key.
  2. Put them in the server `.env`: `PAYNOW_INTEGRATION_ID=…`, `PAYNOW_INTEGRATION_KEY=…` (and `PAYNOW_CURRENCY=USD`).
  3. While Paynow keeps the integration in test mode, set `PAYNOW_AUTH_EMAIL` to the merchant email. Test numbers: `0771111111` succeeds, `0773333333` is cancelled.
  4. Paynow calls `https://<your-site>/api/payments/paynow/result` itself; no setup is needed there.
  Without the keys, the Pay page offers proof upload only.
- **Later:** South Africa (PayFast/Yoco/Paystack) or Stripe plug in through the same `PaymentProvider` interface in `src/lib/payments/provider.ts`.

### Security, QA and launch (Stage 10)
- **Checks:** `npm test` (unit + integration), `npm run e2e` (a visitor all the way to a paid project on a phone-sized screen, with a mock Paynow and accessibility checks), `npm run typecheck`, `npm run lint`.
- **Security:** per-IP rate limits, virus scanning hook (ClamAV), strict security headers (CSP, HSTS), upload checks by real file content. Full review: [`docs/SECURITY-REVIEW.md`](docs/SECURITY-REVIEW.md).
- **Backups:** `npm run backup` (database + uploaded files, keeps 14) and `npm run backup:restore-test` (proves a backup restores).
- **Monitoring:** `GET /api/health` for an uptime monitor (details with the cron secret). Server errors and failed automation jobs email the studio (max one per problem per hour; optional Slack/Discord webhook).
- **Legal:** Terms, Privacy and Cookies pages written from the business rules (deposit, revisions, ownership on full payment).
- **Staging vs production, launch checklist:** [`docs/LAUNCH.md`](docs/LAUNCH.md). **Known gaps:** [`docs/KNOWN-GAPS.md`](docs/KNOWN-GAPS.md).
- **Video editing** shows "From $5,000" (a starting price). Tick *Starting price* on any rate in Admin → Rates to do the same.
