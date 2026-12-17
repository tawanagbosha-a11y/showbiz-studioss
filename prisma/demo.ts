/**
 * DEMO DATA for trying the client portal before the admin tools (Stage 7) exist.
 *
 *   npm run db:demo            create the demo client + project, print a sign-in link
 *   npm run db:demo -- --remove   delete every demo record and file
 *
 * Everything is clearly marked [DEMO] and uses an @showbiz.test email (not a real person).
 * Never run this against the live database.
 */
import { copyFile, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { createLoginToken } from "../src/lib/auth/tokens";

const db = new PrismaClient();
const EMAIL = "demo-client@showbiz.test";
const STORAGE = path.resolve(process.env.STORAGE_DIR || "storage");
const APP = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function remove() {
  const client = await db.client.findUnique({ where: { email: EMAIL }, include: { projects: true } });
  if (client) {
    const pids = client.projects.map((p) => p.id);
    const invoices = await db.invoice.findMany({ where: { clientId: client.id }, select: { id: true } });
    await db.activityLog.deleteMany({ where: { OR: [{ entityId: { in: [...pids, client.id] } }, { actorId: client.userId ?? "-" }] } });
    await db.message.deleteMany({ where: { projectId: { in: pids }, parentId: { not: null } } });
    await db.message.deleteMany({ where: { projectId: { in: pids } } });
    await db.revision.deleteMany({ where: { projectId: { in: pids } } });
    await db.review.deleteMany({ where: { clientId: client.id } });
    await db.payment.deleteMany({ where: { invoiceId: { in: invoices.map((i) => i.id) } } });
    await db.invoice.deleteMany({ where: { clientId: client.id } });
    await db.file.deleteMany({ where: { projectId: { in: pids } } });
    await db.project.deleteMany({ where: { id: { in: pids } } });
    await db.enquiry.deleteMany({ where: { clientId: client.id } });
    await db.client.delete({ where: { id: client.id } });
    for (const id of pids) await rm(path.join(STORAGE, "projects", id), { recursive: true, force: true });
  }
  await db.emailOutbox.deleteMany({ where: { to: EMAIL } });
  await db.user.deleteMany({ where: { email: EMAIL } });
  await db.user.deleteMany({ where: { email: "studio-demo@showbiz.test" } });
}

async function create() {
  await remove();
  const studio = await db.user.create({ data: { email: "studio-demo@showbiz.test", role: "ADMIN", name: "Showbiz Studios" } });
  const user = await db.user.create({ data: { email: EMAIL, role: "CLIENT", name: "[DEMO] Rudo" } });
  const client = await db.client.create({
    data: {
      clientId: "SBZ-DEMO-0001", userId: user.id, name: "Rudo Moyo [DEMO]", company: "Harare Hockey Club [DEMO]",
      industry: "SPORTS", email: EMAIL, phone: "+263770000000", country: "ZW", city: "Harare", consentAt: new Date(), consentVersion: "demo",
    },
  });
  const now = Date.now(), day = 864e5;
  const stage = (name: string, i: number, status: "DONE" | "ACTIVE" | "PENDING") => ({
    name: name as never, position: i, status, completedAt: status === "DONE" ? new Date(now - (6 - i) * day) : null,
    dueDate: status === "PENDING" ? new Date(now + (i + 1) * 3 * day) : null,
  });
  const names = ["BRIEF", "CONCEPT", "DESIGN", "REVISIONS", "FINAL", "DELIVERED"];

  // Project 1: in design, waiting on the client's approval
  const p1 = await db.project.create({
    data: {
      code: "P-DEMO-0001", clientId: client.id, title: "[DEMO] 2027 home & away kits", status: "IN_PROGRESS", revisionLimit: 2,
      serviceSlugs: ["sports-kits"], dueDate: new Date(now + 21 * day),
      stages: { create: names.map((n, i) => stage(n, i, i < 2 ? "DONE" : i === 2 ? "ACTIVE" : "PENDING")) },
    },
  });
  // Project 2: delivered, balance unpaid → finals locked, review invited
  const p2 = await db.project.create({
    data: {
      code: "P-DEMO-0002", clientId: client.id, title: "[DEMO] Club logo refresh", status: "DELIVERED", revisionLimit: 2, revisionsUsed: 1,
      serviceSlugs: ["brand-identity"], brief: { general: { goal: "[DEMO] Modernise the crest for sponsors" } }, briefSubmittedAt: new Date(now - 20 * day),
      stages: { create: names.map((n, i) => stage(n, i, "DONE")) },
    },
  });

  const logo = path.resolve("public/brand/logo-electric-midnight.png");
  const addFile = async (projectId: string, kind: "DELIVERABLE" | "FINAL", filename: string) => {
    const key = `projects/${projectId}/demo-${kind.toLowerCase()}-${filename}`;
    await mkdir(path.dirname(path.join(STORAGE, key)), { recursive: true });
    await copyFile(logo, path.join(STORAGE, key));
    return db.file.create({ data: { projectId, kind, storageKey: key, filename, mimeType: "image/png", sizeBytes: 50_000, uploadedById: studio.id } });
  };
  await addFile(p1.id, "DELIVERABLE", "home-kit-concept-A.png");
  await addFile(p1.id, "DELIVERABLE", "home-kit-concept-B.png");
  await addFile(p2.id, "FINAL", "crest-final-print.png");
  await db.revision.create({ data: { projectId: p2.id, number: 1, notes: "[DEMO] Thicker outline on the stick", status: "DONE" } });

  const inv = (projectId: string, n: string, type: "DEPOSIT" | "BALANCE", status: "PAID" | "SENT", amount: number) =>
    db.invoice.create({ data: { number: `INV-DEMO-${n}`, clientId: client.id, projectId, type, status, currency: "USD", amountMinor: amount, dueDate: new Date(now + 7 * day), paidAt: status === "PAID" ? new Date(now - 10 * day) : null } });
  const d1 = await inv(p1.id, "0001", "DEPOSIT", "PAID", 25_000);
  const d2 = await inv(p2.id, "0002", "DEPOSIT", "PAID", 25_000);
  await inv(p2.id, "0003", "BALANCE", "SENT", 25_000);
  for (const d of [d1, d2]) {
    await db.payment.create({ data: { invoiceId: d.id, provider: "manual", method: "BANK_TRANSFER", status: "SUCCEEDED", currency: "USD", amountMinor: 25_000, receivedAt: new Date(now - 10 * day) } });
  }
  await db.message.create({ data: { projectId: p1.id, authorId: studio.id, body: "[DEMO] Hi Rudo! Two home-kit concepts are up in Files. Approve one, or tell us what to change." } });

  const token = await createLoginToken(db, user.id, "WELCOME");
  console.log(`\nDemo client ${client.clientId} ready (2 projects, 3 invoices).`);
  console.log(`Sign in (link works once, 7 days):\n  ${APP}/portal/verify?token=${token}\n`);
  console.log("Remove it all with: npm run db:demo -- --remove\n");
}

(process.argv.includes("--remove") ? remove().then(() => console.log("Demo data removed.")) : create())
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
