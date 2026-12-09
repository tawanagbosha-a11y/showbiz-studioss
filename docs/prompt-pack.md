# Showbiz Studios (Showbiz Creative Agency): Claude Code Prompt Pack

How to use: run Claude Code in an empty folder. Paste the MASTER BRIEF first, then run stages 1 to 10 one at a time. Review each stage before moving on. Every stage ends with "stop and summarise", so nothing gets rushed.

Placeholders to fill before you start: `[PHONE]`, `263784948555` (international format, no +, e.g. 263771234567), `[EMAIL]`, `Belvedere, Harare, Zimbabwe`, `[SOCIAL_HANDLES]`, `[LOGO_FILES]`, `[RATES]`.

---

## Design inspiration (from Behance, Dribbble and Adobe Firefly research)

Patterns to carry into the build:
- **Fashion:** bold graphics, oversized type and urban culture (modern streetwear identities); "new vintage" and slow-fashion warmth; industrial line work mixed with modern asymmetry (Behance identity case studies); luxury-with-vintage-flair (heritage craftsmanship feel).
- **Sports:** badge and crest marks, custom type, mascot-led systems, athlete monograms (rugby, hockey identities on Behance and Dribbble); motion-graphics packs for match day.
- **Photography (Firefly):** period-appropriate styling, simple studio backgrounds, dramatic natural light, soft focus, analog film grain; Firefly Boards and Style Reference to keep a consistent look across assets. Firefly output is positioned by Adobe as commercially safe.

Suggested look: **"Modern Heritage"**. A clean modern grid with old-school detail: film grain, halftone, stamp or badge marks, serif display type against a sharp sans, layered blues (midnight, navy, royal) with ice, sky and electric blue for headings and accents. Confirm the final palette with your own logo colours.

Starter Firefly mood board (12 Adobe Stock references in 4 groups: Fashion, Sports, Badges & Retro Marks, Corporate): https://firefly.adobe.com/boards/id/urn:aaid:sc:EU:4b7f5c2c-ca4d-4054-86cd-87fb9d7f2d95
In Stage 2, add this line to the prompt: "Use the attached mood board screenshots as the visual reference."

Extend it with your own picks (before Stage 2): one Firefly Board for fashion, one for rugby/hockey/pool, one for corporate. Save 15 to 20 references each into `/design/references/`.

---

## MASTER BRIEF (paste first)

```
You are my lead engineer and design partner. We are building the full business system and website for SHOWBIZ STUDIOS, commonly known as SHOWBIZ CREATIVE AGENCY, a branding and creative agency.

BUSINESS
- Services: branding, logo and identity, flyers and print, social media content, sports team kits and graphics, fashion lookbooks, corporate brand refreshes.
- Target clients: (1) sports: rugby, hockey, pool and more; (2) fashion brands; (3) big corporate brands with weak social media presence, e.g. Lobels, Bakers Inn.
- Market: start in Southern Africa (Zimbabwe, South Africa, Botswana, Zambia, Namibia, Mozambique), be global by end of 2027.
- This is a LONG-TERM brand. Nothing rushed. Trust matters more than speed: clean, honest, professional.

THE SYSTEM
1. Public website for Showbiz Studios.
2. Two portals: ADMIN (me) and CLIENT.
3. New clients can register or enquire; each is saved in a database and gets a unique client ID (format SBZ-YYYY-0001).
4. Fully automated workflow: enquiry, quote, deposit, project, revisions, delivery, invoice, review.
5. All prices come from one editable rates config that I will provide. Never hard-code prices anywhere else.
6. WhatsApp button on every page with my contact details.

DESIGN DIRECTION
"Modern Heritage", BLUE ON BLUE: modern fashion cool with old-school detail (film grain, halftone, badge/stamp motifs, serif display + sharp sans). All-blue palette: midnight #06122E / navy #0A1F4D / royal #13317A backgrounds; headings separated by shade: H1 ice #D6E6FF, H2 sky #8DBBFF, H3 electric #3D7BFF (also the accent). Logo recoloured to match (public/brand). Sports sections feel energetic and crest/badge-led. Corporate section feels calm and credible.

CONTACT (use placeholders until I fill them)
Phone [PHONE], WhatsApp 263784948555, Email [EMAIL], Address Belvedere, Harare, Zimbabwe, Socials [SOCIAL_HANDLES].

RULES
- Work in small stages. After each stage: run it, test it, then stop and summarise what exists, what is missing, and what you need from me.
- Ask me before choosing anything that costs money or is hard to reverse.
- Never invent testimonials, client logos, case studies, awards or statistics. Use clearly marked placeholders until I supply real ones.
- Keep secrets in .env, never commit them.
- Build for multi-currency, multi-language and multi-country from day one, even though we launch in Southern Africa.
- Mobile first: most clients will use phones on mobile data, so keep pages light and fast.
- Write a README and keep a CHANGELOG as we go.
```

---

## STAGE 1: Plan and foundation

```
Before writing code, propose a tech stack and architecture for the master brief, optimised for: one-person admin, low running cost, easy to maintain, scales to global. My preference is Next.js + TypeScript + PostgreSQL (with Prisma) + Tailwind, hosted on something affordable, but challenge that if there is a better fit and explain in 5 lines max.

Then:
1. Show a folder structure.
2. Show the database schema: users, clients (with unique client_id), enquiries, quotes, quote_items, projects, project_stages, files, revisions, invoices, payments, messages, reviews, services, rates, activity_log. Include created_at/updated_at, soft delete, and a country + currency field on clients.
3. Show the unique client ID generator (SBZ-YYYY-0001, sequential, race-condition safe).
4. Set up the repo, linting, env handling, and a seed script.

Stop and summarise. Do not build UI yet.
```

## STAGE 2: Brand system and design language

```
Build the Showbiz design system as code. Direction: "Modern Heritage". Modern fashion cool plus old-school detail.

Deliver:
- Design tokens (colours, type scale, spacing, radius, shadows) in one file.
- Font pairing: one characterful serif or display face for headlines, one clean sans for body. Use free fonts with commercial licences.
- Components: button, card, badge/stamp, input, modal, nav, footer, section header, image with grain overlay, marquee strip.
- Three section themes that reuse the same system: Sports (crest/badge energy), Fashion (editorial, oversized type), Corporate (calm, credible).
- A /styleguide page showing everything.
- Accessible contrast, visible focus states, reduced-motion support.

Use my logo from [LOGO_FILES] if provided; otherwise use a clean text wordmark placeholder. Stop and summarise.
```

## STAGE 3: Public website

```
Build the public website using the design system.

Pages: Home, Services, Sports, Fashion, Corporate Brands, Work/Portfolio, About, Pricing (reads from rates config), Contact, Get a Quote, Terms, Privacy.

Requirements:
- Home: strong hero, who we serve, 3 industry doors (Sports / Fashion / Corporate), process in 5 steps, featured work, clear "Get a Quote" call to action.
- Sports page speaks to rugby, hockey, pool and other clubs: kits, crests, match-day graphics, sponsor decks.
- Corporate page speaks to established brands with weak social presence: audit, content calendar, social templates, brand refresh.
- Portfolio is driven from the database/admin. Show clearly marked placeholders until I add real work. No fake clients.
- Trust section: process transparency, clear terms, how revisions work, who owns the files, real contact details, business registration details placeholder.
- SEO basics: metadata, sitemap, structured data (Organization, LocalBusiness), fast images.
- Floating WhatsApp button on every page, linking to https://wa.me/263784948555 with a prefilled message ("Hi Showbiz Studios, I'd like to talk about a project"). Include phone, email and address in the footer.
- Fully responsive, tested at 360px width.

Stop and summarise.
```

## STAGE 4: Rates engine and quote calculator

```
Create a single editable rates config (JSON or database table with an admin screen) that drives every price on the site and every automated quote.

I will provide the rates; build it so I can add or change: services, packages, add-ons, rush fees, revision limits, deposit percentage, tax/VAT per country, and currency conversion (USD as base, plus ZAR, BWP, ZMW, NAD, ZWG, MZN, extendable).

Rates: [RATES]. If this is still empty, build with obviously fake placeholder values and flag them.

Then build:
- A "Get a Quote" wizard on the public site: pick industry, pick services and add-ons, timeline, see live total in the visitor's currency, submit.
- The server must recalculate the price itself. Never trust the browser's total.
- Quotes are saved, numbered, valid for N days, and exportable as PDF.

Add unit tests for the pricing logic. Stop and summarise.
```

## STAGE 5: Client onboarding and unique IDs

```
Build client onboarding.

- Enquiry or quote submission creates a lead. When the quote is accepted, or I approve the lead, the client is created in the database with a unique ID (SBZ-YYYY-0001).
- Capture: name, company, industry (sports / fashion / corporate / other), country, city, phone/WhatsApp, email, social handles, how they found us.
- Duplicate detection by email and phone.
- Client receives a welcome email with their client ID and a secure link to set up their portal login (magic link or password).
- Consent checkbox for data processing; store timestamp. Comply with POPIA (South Africa) and Zimbabwe's data protection law basics, and design for GDPR so we are ready for global.

Stop and summarise with a sample client record.
```

## STAGE 6: Client portal

```
Build the CLIENT portal at /portal.

Features:
- Secure login, password reset, optional 2FA.
- Dashboard: active projects, current stage, next action, balance due.
- Project page: stage tracker (Brief, Concept, Design, Revisions, Final, Delivered), file previews, approve/request-changes buttons, revision counter against the plan limit.
- File area: upload references, download finals (final files unlock only after the final payment is cleared).
- Messages: threaded chat per project, with email notification.
- Quotes, invoices and payment history with PDF download.
- Brief form per service (guided questions, e.g. kit colours and sponsors for a rugby club).
- Request new project.
- Review request after delivery.

Clients must only ever see their own data. Write tests that prove one client cannot read another client's data. Stop and summarise.
```

## STAGE 7: Admin portal

```
Build the ADMIN portal at /admin, for me only.

Features:
- Login with mandatory 2FA, session timeout, audit log of every admin action.
- Dashboard: new enquiries, quotes awaiting reply, active projects, overdue items, revenue this month, outstanding balances.
- Clients: searchable list, full profile, history, notes, tags, client ID shown everywhere.
- Pipeline (kanban): Lead, Quoted, Deposit Paid, In Progress, Revisions, Delivered, Paid.
- Projects: assign stages, deadlines, upload deliverables, internal notes.
- Rates and services editor (the Stage 4 config).
- Portfolio manager and testimonial manager (testimonials only published after the client approves).
- Invoices and payments: create, send, mark paid, export CSV for accounting.
- Reports: revenue by industry, by country, by service; lead sources; conversion rate.
- Settings: contact details, WhatsApp number, email templates, business info.
- Optional later: team members with roles (designer, account manager).

Stop and summarise.
```

## STAGE 8: Automation

```
Automate the full lifecycle with a job queue and event system.

Triggers and actions:
1. New enquiry: auto-reply to client (email + WhatsApp link), notify me, create lead.
2. Quote sent: reminder after 2 days, reminder after 5 days, auto-expire after validity period.
3. Quote accepted: create client + ID, generate deposit invoice, send payment link, create project with default stages.
4. Deposit paid: unlock project, notify me, send client the brief form.
5. Stage changes: notify client automatically.
6. Revision limit reached: offer paid extra revision from the rates config.
7. Final delivered: generate final invoice, release files on payment, request a review after 7 days.
8. Overdue invoice: polite reminder sequence (3 steps).
9. Weekly digest to me: pipeline, money in, money owed, stuck projects.

All email templates editable by me, with brand styling. Everything idempotent and logged. For WhatsApp: start with click-to-chat links and prefilled messages; design the code so the WhatsApp Business API can be added later without a rewrite. Ask me before enabling anything paid. Stop and summarise.
```

## STAGE 9: Payments

```
Add payments, designed for Southern Africa first, global later.

- Abstract the payment provider behind one interface.
- Research and recommend providers for: Zimbabwe (EcoCash/Paynow style mobile money and cards), South Africa (PayFast / Yoco style), plus Stripe or similar for international cards and later expansion. Present options with fees and availability, and let me choose before integrating.
- Support deposit + balance payment plans from the rates config, multi-currency display, PDF receipts, manual "mark as paid" for bank transfers/cash with proof-of-payment upload.
- Webhooks verified and idempotent. Never store card data.

Stop and summarise.
```

## STAGE 10: Security, QA and launch

```
Harden and test the whole system.

- Security review: auth, access control between clients, file upload validation and virus scanning, rate limiting, CSRF, XSS, SQL injection, secrets handling, backups with restore test.
- Tests: unit (pricing, ID generator), integration (quote to client to project to invoice), end-to-end (visitor to paid project).
- Performance: Lighthouse 90+ on mobile for the public pages, images optimised for low data.
- Accessibility pass.
- Legal pages filled properly: Terms (ownership transfer on full payment, revision policy, deposit refund policy), Privacy, Cookies.
- Monitoring and error alerts. Staging and production environments. A launch checklist.

Produce a final report of known gaps. Stop and summarise.
```

---

## GROWTH PROMPTS (use later)

### Expansion toward global by end of 2027
```
Make the system ready for global expansion in phases:
Phase 1 (now): Southern Africa, English, USD + local currencies.
Phase 2 (H1 2027): East and West Africa, add currencies and payment providers.
Phase 3 (H2 2027): international; add i18n with language switching (start with English, Portuguese for Mozambique/Angola, French), time-zone aware scheduling, country-specific tax rules, regional pricing in the rates config.
Audit the code for anything still assuming a single country, currency or language and fix it.
```

### Portfolio and case-study builder
```
Add a case-study template (problem, approach, result, assets) so each finished project can be published in two clicks, only with the client's approval recorded.
```

### Lead generation for the three target groups
```
Create outreach assets for sports clubs, fashion brands and corporate brands with weak social presence: a one-page "social media audit" report generator (admin enters a brand's handles and observations, the system outputs a branded PDF), plus 3 email templates per segment. No fake claims; every number must come from the audit input.
```

---

## FIREFLY / BEHANCE INSPIRATION PROMPTS (for your own boards)

Paste into Adobe Firefly (use Style Reference with your saved images for consistency):

1. Fashion: `Editorial fashion photograph, modern streetwear mixed with 1980s vintage tailoring, simple warm studio backdrop, dramatic natural light, soft focus, analog film grain, Southern African models`
2. Rugby: `Vintage rugby club crest and badge system, bold serif lettering, halftone texture, deep green and cream, modern flat vector finish, jersey mockup`
3. Hockey: `Retro field hockey club identity, circular badge, stitched patch look, modern minimal layout, warm paper background`
4. Pool: `Old-school pool hall poster meets modern branding, neon accent on dark felt green, bold condensed type, grain overlay`
5. Corporate: `Clean modern bakery brand social media template set, heritage logo, warm cream background, confident photography, consistent grid`

On Behance, search and save to a mood board: "streetwear brand identity", "rugby club branding", "hockey brand identity", "retro badge logo", "social media branding system", "bakery brand identity".

---

## Assessment checklist (what to review after each stage)

- Does it look like a brand clients would trust with real money?
- Can a client only see their own data?
- Does every price come from the rates config?
- Is every placeholder clearly marked, with no fake claims?
- Does the WhatsApp button work on a phone?
- Can you run your day from the admin dashboard alone?
