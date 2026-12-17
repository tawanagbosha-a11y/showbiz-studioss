# Final report: what's done and the known gaps (Stage 10, 17 Dec 2026)

## Quality results

| Check | Result |
|---|---|
| Unit + integration tests (`npm test`) | 163 passing in 11 files: pricing, ID generator, quotes, onboarding, auth, client isolation, admin, automation, payments, security, monitoring |
| End-to-end (`npm run e2e`) | Passes: visitor → quote → accept → client ID → EcoCash deposit → delivered → proof of transfer approved → card balance → project paid, on a 360px phone screen |
| Accessibility | axe (WCAG 2.1 AA): no serious or critical issues on the 8 pages checked during the e2e run (public, portal, pay, admin). Lighthouse accessibility: 100 on all 13 public pages |
| Lighthouse mobile performance | 89–94 on all 13 public pages (single runs vary ±3; median ≥ 90). Best practices 100, SEO 100. Pages weigh 340–360 KB |
| Security | See `SECURITY-REVIEW.md` |
| Backups | Backup + restore test pass |
| Type check / lint / `npm audit` | Clean / clean / 0 vulnerabilities |

## Gaps that need you (decisions or details)

1. **Hosting, domain, scheduler, off-site backups.** These cost money, so they're your call (`LAUNCH.md` lists the options).
2. **Paynow live keys.** Online payments are off until you add them; clients can still pay by transfer + proof.
3. **Resend key + verified domain.** The current key was rejected, so emails are only logged until it's fixed.
4. **Registration and tax numbers.** Placeholders, shown in orange on the site and on PDFs.
5. **Bank/EcoCash merchant details** for the "Paid another way?" box.
6. **Real exchange rates and tax rules.** Current FX values are placeholders.
7. **Rush and extra-revision prices.** Off until you set them.
8. **Privacy policy blanks.** Hosting provider/country and the retention period for enquiries that don't go ahead.
9. **Legal review.** Terms, Privacy and Cookies are written in plain English from your rules (50% non-refundable deposit, 3-day quotes, ownership on full payment). A lawyer should read them once.
10. **Real portfolio, testimonials and client logos.** Placeholders stay until you supply real, approved ones.
11. **Your studio login.** Run `npm run admin:create -- tawanagbosha@gmail.com "Your Name"` on the live server.

## Technical gaps (known, not blocking launch)

- **Virus scanning needs ClamAV on the server.** Free; the code is ready, and it's off until `CLAMAV_HOST` is set.
- **Lighthouse home/sports sometimes score 89.** The limit is React start-up time on a simulated slow phone. Next step if needed: fewer client components in the header.
- **File storage is the server's disk.** A cloud bucket (S3/R2) would make hosting easier to scale; that's a paid choice.
- **WhatsApp messages are click-to-send links**, not sent automatically. The Business API is paid and not connected.
- **Online payments are USD only (Paynow).** ZAR/other currencies are paid by transfer + proof. PayFast/Yoco/Stripe can be added later behind the same payment interface.
- **No refunds through Paynow from the admin.** Refunds are done in the Paynow dashboard and recorded by hand.
- **Language: English only.** Text isn't translated yet (planned for the 2027 growth phase).
- **Error alerts go by email.** There's no dashboard such as Sentry; that can be added later (paid).
- **The CSP allows inline scripts** (Next.js needs them), and the rate limit trusts the host's proxy headers. Details in `SECURITY-REVIEW.md`.
