/**
 * Create (or reset) a studio admin and print a one-time setup link (24 hours).
 *   npm run admin:create -- you@example.com "Your Name"
 * The link sets a password and switches on two-step sign-in, which is mandatory.
 * Running it again for an existing admin resets their password and 2FA.
 */
import { PrismaClient } from "@prisma/client";
import { createLoginToken } from "../src/lib/auth/tokens";

const db = new PrismaClient();
const [email, ...nameParts] = process.argv.slice(2);
const APP = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function main() {
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Usage: npm run admin:create -- you@example.com "Your Name"');
  const normalized = email.trim().toLowerCase();
  const existing = await db.user.findUnique({ where: { email: normalized }, include: { client: true } });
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
