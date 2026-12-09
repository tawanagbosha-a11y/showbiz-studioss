# Showbiz Studios (Showbiz Creative Agency)

Website + business system: public site, client portal, admin portal, automated enquiry → quote → project → invoice workflow.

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
- **Edit prices at `/admin/rates`.** Set `ADMIN_USER` and `ADMIN_PASSWORD` (12+ chars) in `.env`; without them admin stays locked. Temporary until Stage 7 (accounts + 2FA).
- Engine: `src/lib/pricing/engine.ts` (tests in `tests/pricing.test.ts`). The browser only sends *what* was chosen; the server reprices from the database.
- Exchange rates and tax are **placeholders** until you set them in admin (flagged to clients as provisional).
- A service with no active price shows as "priced on request"; requests for those become enquiries.
- Quotes: `/quote/<token>` (private link) and `/quote/<token>/pdf`.
- Database changes: never run `prisma migrate reset` on real data. Generate migrations with `prisma migrate dev` (interactive) or `prisma migrate diff`.
