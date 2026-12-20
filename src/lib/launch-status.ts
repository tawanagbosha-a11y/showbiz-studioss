import "server-only";
import type { PrismaClient } from "@prisma/client";
import { isPlaceholder } from "@/config/business";
import { SITE_MODE } from "@/config/mode";
import { siteUrl } from "@/config/seo";
import { paynowConfigFromEnv } from "@/lib/payments/paynow";
import { scannerConfig } from "@/lib/security/virus-scan";
import { loadBusiness } from "@/lib/settings/business";

export type Check = { label: string; state: "ok" | "off" | "todo"; note: string; mvp: boolean };

/** One honest list of what's live, what's switched off, and what still needs doing. */
export async function launchStatus(db: PrismaClient, now = new Date()): Promise<{ mode: string; checks: Check[]; mvpReady: boolean }> {
  const b = await loadBusiness();
  const tick = await db.setting.findUnique({ where: { key: "lastTick" } });
  const lastTick = typeof tick?.value === "string" ? new Date(tick.value) : null;
  const tickFresh = !!lastTick && now.getTime() - lastTick.getTime() < 90 * 60_000;
  const admins = await db.user.count({ where: { role: "ADMIN", twoFactorEnabledAt: { not: null }, deletedAt: null } });
  const checks: Check[] = [
    { label: "Website address", mvp: true, state: siteUrl.startsWith("https://") ? "ok" : "todo", note: siteUrl.startsWith("https://") ? siteUrl : "Set APP_URL to your https:// address before building." },
    { label: "Studio login with 2-step sign-in", mvp: true, state: admins > 0 ? "ok" : "todo", note: admins > 0 ? `${admins} studio account(s)` : 'Run: npm run admin:create -- you@example.com "Your Name"' },
    { label: "Emails to clients", mvp: true, state: process.env.RESEND_API_KEY ? "ok" : "todo", note: process.env.RESEND_API_KEY ? "Sending through Resend" : "RESEND_API_KEY missing: quotes, links and receipts are only logged, not sent." },
    { label: "Timed reminders (scheduler)", mvp: true, state: tickFresh ? "ok" : "todo", note: tickFresh ? `Last run ${lastTick!.toISOString().slice(0, 16).replace("T", " ")} UTC` : "Not running: switch on the free GitHub Actions scheduler (docs/MVP.md)." },
    { label: "Pay by transfer + proof", mvp: true, state: b.paymentInstructions.trim() ? "ok" : "todo", note: b.paymentInstructions.trim() ? "Bank/EcoCash details shown to clients" : "Add your bank / EcoCash merchant details in Settings → Payment instructions." },
    { label: "Online payments (EcoCash, cards)", mvp: false, state: paynowConfigFromEnv() ? "ok" : "off", note: paynowConfigFromEnv() ? "Paynow connected" : "Off until Paynow keys are added. Clients pay by transfer + proof meanwhile." },
    { label: "Virus scan on uploads", mvp: false, state: scannerConfig() ? "ok" : "off", note: scannerConfig() ? "ClamAV connected" : "Off until ClamAV runs on the server (free)." },
    { label: "Registration / tax numbers", mvp: false, state: isPlaceholder(b.businessRegistration) ? "off" : "ok", note: isPlaceholder(b.businessRegistration) ? "Hidden on the site until you add them in Settings." : "Shown on site and PDFs" },
  ];
  return { mode: SITE_MODE, checks, mvpReady: checks.filter((c) => c.mvp).every((c) => c.state === "ok") };
}
