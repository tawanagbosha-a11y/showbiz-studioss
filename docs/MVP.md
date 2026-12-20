# Showbiz Studios MVP (launch-ready lite)

The smallest version that can take real clients and real money, and can go live this week.
It's the same codebase, switched to **MVP mode** (`SITE_MODE=mvp`, the default).

## What's in

| A client can… | How |
|---|---|
| See services and published prices | Pricing page. Video editing shows "From $5,000" |
| Get an instant quote | Quote wizard → quote page + PDF, valid 3 days |
| Accept and become a client | Gets a client ID (SBZ-2026-0001) and a portal login |
| Pay the 50% deposit | Bank transfer / EcoCash send-money, then upload proof; you approve in Admin; receipt PDF goes out |
| Follow the project | Portal: stages, brief, uploads, messages, approvals, revisions |
| Pay the balance and get files | Final invoice on delivery; files unlock when paid |
| Chat any time | WhatsApp button (+263 78 494 8555) |

And you (Admin) get leads, quotes, projects, invoices, rates, settings, automation and a **Launch status** card.

## What MVP mode hides (until it's real)

- **Portfolio and testimonial sections:** hidden until you publish approved work. No grey "coming soon" boxes.
- **Registration and tax number:** hidden until added in Settings.
- **Currencies with made-up exchange rates:** only USD shows until you enter real rates in Rates.
- **The founder photo slot on About:** hidden.
- **Privacy policy blanks:** written in plain words instead of `[TO BE CONFIRMED]`.
- **Online EcoCash/card payments, virus scan:** switch on by themselves when their keys are added.

Want to see everything, placeholders included? Set `SITE_MODE=full`.

## Running costs (check the live prices before you buy)

| Item | Pick | Cost |
|---|---|---|
| Hosting (site + database + files) | **Railway Hobby**: no server to manage | $5/month minimum, which includes $5 of usage ([Railway pricing](https://docs.railway.com/pricing/plans)). Expect about $5–10 |
| Alternative | Hetzner small cloud server: cheaper per unit, but you manage it | about €5–6/month ([Hetzner](https://www.hetzner.com/cloud/cost-optimized)) |
| Email | **Resend free** | $0 for 3,000 emails/month, max 100/day ([Resend](https://resend.com/blog/new-free-tier)) |
| Scheduler | **GitHub Actions** (already in the repo) | $0 |
| Payments | Transfer + proof now; Paynow later | $0 now; Paynow fees are paid by the client |
| Domain | e.g. `showbizstudios.co.zw` | Yearly fee from a registrar |

## Go live: 8 steps

1. **Resend:** create a new API key, verify your domain, and put the key in the host's environment settings as `RESEND_API_KEY`.
2. **Railway:** create a project from the GitHub repo, then add PostgreSQL and a volume mounted at `/data`.
3. **Environment variables** (Railway → Variables): `DATABASE_URL` (from Railway Postgres), `APP_URL=https://your-domain`, `APP_ENV=production`, `STORAGE_DIR=/data/storage`, `AUTH_SECRET` and `CRON_SECRET` (each: a long random string), `RESEND_API_KEY`, `EMAIL_FROM`.
4. **Commands:**
   - Build: `npm ci && npx prisma migrate deploy && npm run db:seed && npm run build`
   - Start: `npm start`
5. **Domain:** point it at Railway (HTTPS is automatic).
6. **Your login:** run `npm run admin:create -- tawanagbosha@gmail.com "Your Name"` in Railway's shell, open the link, and set up 2-step sign-in. Keep the backup codes safe.
7. **Settings → Payment instructions:** add your bank and EcoCash merchant details. Clients see these on the Pay page.
8. **Scheduler:** in GitHub → Settings → Secrets → Actions, add `SITE_URL` and `CRON_SECRET`. The *Scheduler* workflow then runs reminders every 30 minutes.

Done when **Admin → Launch status** disappears, because everything needed is green.

**Smoke test (10 minutes):** on your phone, get a quote → accept → open the welcome email → portal → upload proof of a $1 test → approve it in Admin → receipt arrives.

## First 30 days: what to watch

- **Enquiries per week, and the % that accept a quote.** This tells you if prices and the wizard work.
- **Days from quote to deposit paid.** If it's slow, consider turning on Paynow.
- **Where enquiries come from** ("How did you hear about us?" in Leads).
- **Anything clients ask on WhatsApp that the site should answer.** Add it to the FAQ or services copy.

## Next upgrades (in this order)

1. Paynow keys: instant EcoCash/card payments.
2. Real portfolio and testimonials, published with each client's approval.
3. Real exchange rates: ZAR and other currencies show.
4. ClamAV, off-site backups, and a legal review of the Terms.
