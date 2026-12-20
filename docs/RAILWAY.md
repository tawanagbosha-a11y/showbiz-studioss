# Put Showbiz Studios online with Railway

About 20 minutes, and it works from a phone. Railway reads the GitHub repo, builds it, and then the
app sets itself up: database tables, your rates, cached pages, and your first studio login.
Nothing needs typing in a terminal.

> Railway changed its config files in Dec 2026, so this repo needs **no** Railway config file.
> Railway's defaults (`npm run build`, `npm start`) are all it needs.

## 1. Account (you pay Railway directly)
1. Go to **railway.com** → *Login with GitHub* (the account that owns `showbiz-studioss`).
2. Choose the **Hobby** plan: $5/month, which includes $5 of usage. Expect roughly $5–10/month.

## 2. Project + database
1. **New Project → Deploy from GitHub repo → `showbiz-studioss`.** The first build may fail because there's no database yet. That's expected.
2. In the project: **+ Create → Database → PostgreSQL.**

## 3. Storage for uploaded files
Add a **Volume** to the **showbiz-studioss** service (right-click the service → *Attach volume*, or **+ Create → Volume** and pick the service). Mount path: `/data`.
The app finds the volume by itself.

## 4. Variables
Service → **Variables → Raw Editor**, paste this, then fill in the three secrets:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
APP_ENV=production
AUTH_SECRET=
CRON_SECRET=
ADMIN_EMAIL=tawanagbosha@gmail.com
ADMIN_NAME=Your Name
RESEND_API_KEY=
EMAIL_FROM=Showbiz Studios <onboarding@resend.dev>
```

- **`AUTH_SECRET` and `CRON_SECRET`:** two *different* random passwords, 40+ characters each, from your phone's password generator. Never reuse them, and never share them in chat. `AUTH_SECRET` must never change later, or two-step sign-in has to be redone.
- **`RESEND_API_KEY`:** a new key from resend.com → API Keys. With `onboarding@resend.dev`, emails only reach your own Resend address until you verify a domain. Verify your domain in Resend, then change `EMAIL_FROM` to e.g. `Showbiz Studios <hello@your-domain>`.
- Leave anything you don't have yet empty. Online payments and virus scanning stay off by themselves.

Click **Deploy**.

## 5. Web address
Service → **Settings → Networking → Generate Domain** gives you something like `showbiz-studios.up.railway.app`.
Later, add your own domain there (Custom Domain), follow the DNS steps shown, then add a variable
`APP_URL=https://your-domain` and redeploy.

Optional: **Settings → Deploy → Healthcheck path** `/api/health`. Railway then only switches to a new version once it's healthy.

## 6. Your studio login
Service → **Deployments → View logs** and find:

```
Studio account tawanagbosha@gmail.com ready. Open this link within 24 hours (works once):
  https://…/admin/setup?token=…
```

Open it, choose a password (14+ characters), scan the QR code with an authenticator app (Google Authenticator, Microsoft Authenticator…), and **save the backup codes**.
After that, restarts don't touch your login. To reset it, run `admin:create` again (README).

## 7. Finish in Admin
1. **Admin → Settings → Payment instructions:** your bank and EcoCash details.
2. **Admin → Rates:** check your prices (logo $500, poster $100, animation $200, video from $5,000).
3. The **Launch status** card shows what's left.

## 8. Reminders scheduler (free)
GitHub → `showbiz-studioss` → **Settings → Secrets and variables → Actions → New repository secret**:
- `SITE_URL` = your Railway web address (`https://…`)
- `CRON_SECRET` = the same value as on Railway

Then **Actions → Scheduler → Run workflow** once. It should end green, and Launch status shows the scheduler as live.

## 9. Test on your phone (10 minutes)
Get a quote → accept it → welcome email → portal → upload a screenshot as proof of a payment → approve it in Admin → receipt email.

## If something goes wrong
- **Build failed:** Deployments → the failed one → *Build logs*. Send me the red lines (never the variables).
- **"AUTH_SECRET must be set":** the variable is missing or under 32 characters.
- **No setup link in the logs:** check `ADMIN_EMAIL` is set, then *Redeploy*.
- **Emails not arriving:** check `RESEND_API_KEY`. Until your domain is verified, Resend only delivers to your own address.
