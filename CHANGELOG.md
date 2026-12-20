# Changelog

## [1.0.0-rc.3] - 2026-12-20 - Railway-ready
### Added
- Deploys on Railway with its defaults, with no config file (Railway retired those for new services). `npm start` migrates the database, adds default rates, then refreshes cached pages.
- Builds without database access (pages use defaults during the build, refreshed at start-up via `/api/revalidate`).
- Uses Railway's public domain and volume automatically (`RAILWAY_PUBLIC_DOMAIN`, `RAILWAY_VOLUME_MOUNT_PATH`).
- `ADMIN_EMAIL`: the first studio login's setup link is printed in the host's logs. No terminal needed.
- `docs/RAILWAY.md`: a 9-step, phone-friendly go-live guide.
### Changed
- `prisma` and `tsx` are runtime dependencies (needed at start-up on the host).

## [1.0.0-rc.2] - 2026-12-20 - MVP mode
### Added
- `SITE_MODE=mvp` (default): hides empty portfolio/testimonial sections, placeholder registration/tax numbers, the founder photo slot, currencies with placeholder exchange rates, and privacy-policy blanks. `SITE_MODE=full` shows everything.
- Admin dashboard **Launch status** card (also in `/api/health`): what's live, off on purpose, or still needed.
- Free scheduler: GitHub Actions workflow calls `/api/cron/jobs` every 30 minutes once two repo secrets are set.
- `docs/MVP.md`: scope, running costs, 8 go-live steps, first-30-days metrics.
- 3 new tests (166 total).
### Changed
- Revision wording no longer promises a published extra-round price (it's agreed first).

## [1.0.0-rc.1] - 2026-12-17 - Stage 10: Security, QA and launch
### Added
- Per-IP rate limiting (hashed IPs, Postgres) on enquiry/quote forms, sign-in, 2FA, email links, payments and proof uploads.
- ClamAV virus scanning for every upload (fails closed when configured), tested with the EICAR string.
- Security headers: CSP, HSTS, Referrer-Policy, Permissions-Policy, nosniff; `X-Powered-By` removed.
- Error alerts: server errors and permanently failed jobs email the studio (one per problem per hour), plus an optional webhook. `/api/health` for uptime monitoring.
- Backups: `npm run backup` and `npm run backup:restore-test`.
- End-to-end test (`npm run e2e`): visitor → paid project with mock Paynow and axe accessibility checks.
- Cookie policy page; full Terms and Privacy policy.
- "Starting price" option on rates: Video editing now shows "From $5,000".
- Staging mode (`APP_ENV=staging` hides the site from search engines). Launch guide, security review and known-gaps report in `docs/`.
- 17 new tests (163 total).
### Changed
- Lighter fonts (−220 KB per page): Lighthouse mobile performance rose from ~84 to 89–94. Accessibility, best practices and SEO are 100.
- Small "eyebrow" labels use a brighter blue to pass WCAG AA contrast.

## [0.9.0] - 2026-12-17 - Stage 9: Payments
### Added
- One payment provider interface, with Paynow (Zimbabwe) behind it: EcoCash/OneMoney push to the phone, plus Visa/Mastercard on Paynow's hosted page.
- Portal Pay page per invoice, a live status page, and a payment history with receipts.
- Proof-of-payment upload for bank transfer/cash, with admin Approve / Reject (reason emailed to the client).
- PDF receipts (RCT numbers) for every confirmed payment, emailed and downloadable.
- Client-pays fee (editable in Rates), shown before paying.
- Verified, idempotent Paynow webhook (hash check, then a re-check with Paynow), pending payments re-checked by the job runner.
- Admin can attach a proof file when marking an invoice paid.
- 13 new tests (146 total).
### Changed
- Invoice emails and reminders link straight to the Pay page.

## [0.8.0] - 2026-12-17 - Stage 8: Automation
### Added
- Postgres job queue (no paid service): unique keys, safe parallel workers, retries with backoff, failed-job view with Retry/Cancel.
- Events and automations for the whole lifecycle: enquiry auto-reply + studio alert, quote reminders and expiry, accepted quote → project + deposit invoice, deposit paid → brief request, stage updates, revision-limit offer and extra-revision invoice, delivered → final invoice + review request, 3-step overdue reminders, weekly digest.
- Admin → Automation: switches, timings, upcoming/failed/finished jobs, WhatsApp messages to send, "Run due jobs now".
- WhatsApp click-to-chat drafts behind a provider interface (Business API can be added later).
- 11 new editable email templates in brand styling.
- `/api/cron/jobs` (protected by `CRON_SECRET`) and `npm run jobs:work`.
- 22 new tests (133 total).
### Changed
- The client brief stays locked until the deposit is paid.
- Overdue invoices are marked *Overdue* automatically.


## [0.7.0] - 2026-12-17 - Stage 7: Admin portal
### Added
- Studio login with password + mandatory two-step sign-in (set up from a one-time link made by `npm run admin:create`), backup codes, 30-minute idle timeout, 12-hour cap, separate admin sessions.
- Audit log of every admin action and sign-in, with IP (`/admin/audit`).
- Dashboard, pipeline (kanban), searchable clients with profile/notes/tags/history, projects (stages, deadlines, proofs/finals upload, replies, revisions, internal notes), invoices (create, send, part/full payments, void, CSV export), reports (revenue by industry/country/service, lead sources, conversion).
- Portfolio manager (cover upload; live only when published and client-approved) and testimonial manager (only client-approved reviews); featured reviews now show on the home and about pages.
- Settings: contact details, WhatsApp, address, registration/tax numbers, payment instructions, email wording. Used by the website, emails, quote and invoice PDFs.
- New project status *Deposit paid*; emails to clients when the studio replies, uploads files or sends an invoice.
- 19 new tests (111 total): CSV injection, FX/report maths, pipeline mapping, admin session rules, quote → project → deposit → balance → paid.
### Changed
- The temporary `ADMIN_USER`/`ADMIN_PASSWORD` basic login is gone.
### Fixed
- Admin 2FA setup no longer drops back a step after a mistyped code.

## [0.6.0] - 2026-12-17 - Stage 6: Client portal
### Added
- Dashboard: active projects, current stage, next action, balance due, unread messages.
- Project page: 6-stage tracker, guided brief per service (rugby/football kit colours, sponsors, sizes…), design proofs with Approve / Request changes, revision counter against the quote's limit (extra rounds flagged as charged), final files locked until the final payment clears, reference uploads, threaded messages, review after delivery (published only with the client's permission).
- Billing: quotes, invoices (A4 PDF), payment history.
- Request a new project from the portal (becomes a lead).
- Password sign-in (scrypt), lockout after 5 tries, forgot/reset password, optional two-step sign-in (authenticator app, encrypted secret, 10 backup codes), sign out everywhere.
- Private file storage with access-checked downloads; upload type checking by content.
- Email notices to the studio for client portal activity.
- `npm run db:demo` demo data.
- 32 new tests (92 total), including 16 proving one client can't read or change another's data.
### Fixed
- Tables/tab bars with hidden screen-reader labels could widen phone pages; colour pickers no longer save a colour nobody chose.

## [0.5.0] - 2026-12-17 - Stage 5: Client onboarding
### Added
- Clients with unique IDs `SBZ-YYYY-0001` (race-safe), login account, consent time + policy version, local currency.
- Accept a quote online (`/quote/<token>`): terms tick-box, rejects expired quotes, idempotent, shows the client ID and a WhatsApp follow-up.
- Duplicate detection by email (case-insensitive) and phone (normalised to +country format); matches link to the existing client.
- Admin: `/admin/leads` (approve lead → client, duplicate warnings) and `/admin/clients` (welcome status, resend).
- Welcome email with client ID and one-time set-up link; email outbox with once-only sending (Resend, or server log in dev).
- Client portal sign-in with one-time email links (hashed, single-use, expiring, rate-limited, scanner-safe), 30-day sessions, sign out.
- City and social handles on the enquiry form and quote wizard.
- 23 new tests (60 total): phone formats, duplicates, 5 simultaneous sign-ups → 1 client, link reuse/expiry/double-click, quote acceptance, email once-only.
### Fixed
- Local phone numbers (e.g. `077 123 4567`) were rejected; now accepted and stored as `+263771234567`.

## [0.4.0] - 2026-12-09 - Stage 4: Rates engine and quote calculator
### Added
- Real rates: logo $500, poster $100 (each), custom animation $200 (each), video editing $5,000. Other services "priced on request".
- Business terms: 50% non-refundable deposit, quotes valid 3 days, reply within 1 working day.
- Pricing engine (`src/lib/pricing/engine.ts`): one pure function used by the browser (live preview) and the server (the only price saved). Flat or % prices, quantities, add-ons, rush fee, tax per country, multi-currency (USD base + ZAR, BWP, ZMW, NAD, ZWG, MZN, extendable).
- Quote wizard at /quote: industry → services (with quantities) → timeline → details, live total in the visitor's currency (guessed from browser language / hosting geo headers).
- Saved quotes: numbered Q-YYYY-0001, private link `/quote/<token>`, validity from settings, A4 PDF download, "Accept on WhatsApp".
- Admin at /admin/rates (temporary password login): edit prices, add prices/packages/add-ons/rush fees, services, deposit %, quote validity, exchange rates, country currency and tax. Every change audit-logged and live instantly.
- 31 new tests (37 total): pricing logic, tampering, rounding, quote creation against the database.
### Changed
- About page: real founding story (2023, family home). Stamp shows EST. 2023. Email added.
- Terms read deposit % and validity from settings.
### Fixed
- Phone menu on dynamic pages; poster row layout on phones.

## [0.3.0] - 2026-12-09 - Stage 3: Public website
### Added
- Pages: Home, Services, Sports, Fashion, Corporate, Work, About, Pricing, Contact, Get a Quote, Terms (draft), Privacy (draft), 404.
- Enquiry / quote-request form: server-validated (Zod), saves to `enquiries` with consent timestamp, honeypot, per-email limit, activity log. Prefills from links (`/quote?industry=SPORTS&service=sports-kits`).
- Pricing page reads every number from the `rates` and `settings` tables; placeholder rates are flagged on the page.
- Portfolio from the new `portfolio_items` table: only shows items that are published AND client-approved; otherwise marked placeholder slots.
- Trust section: process, terms, revisions, file ownership, real contact details.
- SEO: per-page titles/descriptions/canonicals, Open Graph image, sitemap.xml, robots.txt, Organization + LocalBusiness JSON-LD.
- Site copy in `src/content/site-content.ts`.
### Fixed
- Long placeholder text and long buttons overflowing on 360px phones.
- Thank-you message now scrolls into view and takes focus after submitting.

## [0.2.0] - 2026-12-09 - Stage 2: Brand system and design language
### Added
- Design tokens in one file (`src/styles/tokens.css`): colours, fluid type scale, spacing, radius, shadows, motion.
- Fonts: Fraunces (headlines) + Montserrat (body), both SIL OFL, self-hosted via next/font.
- Components (`src/components/ui`): Button, Card, Stamp, Badge, Input/Textarea/Select/Checkbox, Modal, Nav + MobileMenu, Footer, Section, SectionHeader, GrainImage, Marquee, Logo, WhatsAppFloat.
- Section themes: Sports (heavy italic caps, kit stripes), Fashion (editorial italic serif), Corporate (calm sans, no texture).
- `/styleguide` page (noindex) showing everything.
- Film grain + halftone textures in pure CSS (no image downloads).
- Accessibility: WCAG AA contrast, visible focus rings, skip link, 44px tap targets, reduced-motion support, labelled form errors.
### Changed
- Holding home page in brand style (real home page in Stage 3).
### Fixed
- Mobile menu panel was hidden behind the header's blur effect.

## [0.1.0] - 2026-12-09 - Stage 1: Plan and foundation
### Added
- Next.js 16 + TypeScript + Tailwind 4 project, ESLint, Vitest.
- PostgreSQL schema (Prisma): users, clients, enquiries, quotes, quote_items, projects, project_stages, files, revisions, invoices, payments, messages, reviews, services, rates, settings, activity_log, sequence_counters.
- Race-safe ID generator: SBZ-YYYY-0001 (clients), Q-/P-/INV- numbers. 6 tests.
- Validated env handling (`.env.example`, Zod).
- Seed: 6 services, PLACEHOLDER rates, default settings.
- Brand: "Blue on Blue" colour tokens; logo recoloured into 4 blue variants.
- Contact: WhatsApp +263 78 494 8555, Belvedere, Harare, Zimbabwe.
