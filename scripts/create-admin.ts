/**
 * Create (or reset) a studio admin and print a one-time setup link (24 hours).
 *   npm run admin:create -- you@example.com "Your Name"
 * The link sets a password and switches on two-step sign-in, which is mandatory.
 * Running it again for an existing admin resets their password and 2FA.
 * With --if-needed (used by scripts/start.sh with ADMIN_EMAIL on Railway) it does nothing once
 * that admin has finished setup, so restarts never reset a working login.
 */
import { PrismaClient } from "@prisma/client";
import { createLoginToken } from "../src/lib/auth/tokens";

const db = new PrismaClient();
const args = process.argv.slice(2);
const ifNeeded = args.includes("--if-needed");
const [email, ...nameParts] = args.filter((a) => a !== "--if-needed");
const APP = (process.env.APP_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "http://localhost:3000")).replace(/\/$/, "");

async function main() {
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Usage: npm run admin:create -- you@example.com "Your Name"');
  const normalized = email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email: normalized }, include: { client: true } });
  if (ifNeeded && existing?.role === "ADMIN" && existing.twoFactorEnabledAt) {
    console.log(`Studio account ${normalized} is set up already: nothing to do.`);
    return;
  }
  if (existing?.client) throw new Error("That email belongs to a client. Use a different email for the studio account.");
  const user = existing
    ? await db.user.update({ where: { id: existing.id }, data: { role: "ADMIN", name: nameParts.join(" ") || existing.name } })
    : await db.user.create({ data: { email: normalized, role: "ADMIN", name: nameParts.join(" ") || null } });
  await db.session.deleteMany({ where: { userId: user.id } });
  const token = await createLoginToken(db, user.id, "ADMIN_SETUP");
  await db.activityLog.create({ data: { action: "admin.setup_link_created", entityType: "user", entityId: user.id, meta: { via: "cli" } } });
  console.log(`\nStudio account ${normalized} ready. Open this link within 24 hours (works once):\n  ${APP}/admin/setup?token=${token}\n`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => db.$disconnect());
