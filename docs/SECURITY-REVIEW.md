# Security review (Stage 10)

Reviewed 17 December 2026 against the Stage 10 list. "Tested" means a test in `tests/` or `e2e/` covers it.

| Area | What protects it | Tested |
|---|---|---|
| **Sign-in (clients)** | Email link or password (hashed with scrypt), optional app 2FA with backup codes, account pause after repeated wrong passwords, sessions stored hashed and revocable ("sign out everywhere"). | yes (`auth.test.ts`) |
| **Sign-in (studio)** | Separate cookie and session type; 2FA is mandatory; 30-min idle / 12-h max session; `SameSite=Strict`; every page and action re-checks the session; failed sign-ins logged. | yes (`admin.test.ts`, e2e) |
| **Client ↔ client isolation** | Every portal query is scoped by the signed-in client's ID; files, invoices, receipts and payments return 404 to anyone else. | yes (`portal-isolation.test.ts`, e2e signed-out receipt) |
| **Uploads** | Type taken from the real bytes (not the name), extension must match, 20 MB cap, no SVG/HTML/programs, stored outside the web root under random names, served only through permission-checked routes with `nosniff`. Proof images open in a sandboxed CSP. | yes (`security.test.ts`) |
| **Virus scanning** | ClamAV (`clamd`) scans every upload when `CLAMAV_HOST` is set; if the scanner is down, uploads are refused (fail closed). | yes, with a fake clamd + the EICAR test string |
| **Rate limiting** | Per-IP (hashed) limits in Postgres on enquiry/quote forms, password sign-in, 2FA codes, email links, payments and proof uploads, on top of per-email and per-account limits. | yes |
| **CSRF** | Server Actions only accept same-origin requests (Next.js checks Origin vs Host); cookies are `SameSite`; the only cross-site POST (Paynow webhook) carries no cookies and is hash-verified. | framework |
| **XSS** | React escapes output; email templates escape every value; no user HTML is ever rendered; strict CSP (no third-party scripts, `object-src 'none'`, `frame-ancestors 'none'`). | yes (headers) |
| **SQL injection** | Prisma parameterises everything; the few raw queries use tagged templates (parameters, not strings); a test fails if an unsafe raw query appears. | yes |
| **Payments** | Webhook hash checked, then the status re-fetched from Paynow; amount must match; each payment settles once; no card data ever touches the site. | yes (`payments.test.ts`, e2e forged webhook) |
| **Secrets** | Only in `.env` (git-ignored); `.env.example` has names, never values; git history checked: no keys committed. Payment and email keys are never sent to the browser. | checked |
| **Headers** | CSP, HSTS (1 year), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, no `X-Powered-By`. | yes (e2e) |
| **Dependencies** | `npm audit --omit=dev`: 0 known vulnerabilities on 17 Dec 2026. | checked |
| **Backups** | `npm run backup` (database + files + checksums, keeps 14) and `npm run backup:restore-test` (restores into a throwaway database and compares row counts). | yes (run on 17 Dec 2026: passed) |

## Known limits (accepted for now)

- **CSP allows inline scripts.** Next.js needs them for hydration; a nonce would make every page dynamic and slower. No third-party script origins are allowed, which removes most of the risk.
- **The per-IP rate limit trusts `X-Forwarded-For`.** Correct behind a proxy or CDN (any normal host). On a bare server with no proxy, a script could fake the header; per-email and per-account limits still apply.
- **Virus scanning is off until a ClamAV daemon exists on the server.** See the launch checklist.
- **Backups stay on the same server until an off-site copy is set up** (a paid or third-party choice: ask first).
