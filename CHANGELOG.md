# Changelog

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
