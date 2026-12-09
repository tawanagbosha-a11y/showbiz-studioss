# Changelog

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
