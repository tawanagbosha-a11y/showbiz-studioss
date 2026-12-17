// Removes everything the end-to-end run created (its client, quote, project, invoices, payments, admin).
// Only touches rows tied to the e2e email addresses, plus jobs/emails/WhatsApp drafts that mention them.
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
const CLIENT = process.env.E2E_EMAIL || "rudo-e2e@example.com";
const ADMIN = "e2e-admin@example.com";
(async () => {
  const clients = await db.client.findMany({ where: { email: CLIENT } }); const cids = clients.map((c) => c.id);
  const pids = (await db.project.findMany({ where: { clientId: { in: cids } } })).map((p) => p.id);
  const iids = (await db.invoice.findMany({ where: { clientId: { in: cids } } })).map((i) => i.id);
  const pays = (await db.payment.findMany({ where: { invoiceId: { in: iids } } })).map((p) => p.id);
  const enq = (await db.enquiry.findMany({ where: { email: CLIENT } })).map((e) => e.id);
  const qids = (await db.quote.findMany({ where: { enquiryId: { in: enq } } })).map((q) => q.id);
  const users = (await db.user.findMany({ where: { email: { in: [CLIENT, ADMIN] } } })).map((u) => u.id);
  const ids = [...cids, ...pids, ...iids, ...pays, ...enq, ...qids];
  await db.file.deleteMany({ where: { OR: [{ paymentId: { in: pays } }, { projectId: { in: pids } }] } });
  await db.payment.deleteMany({ where: { id: { in: pays } } });
  await db.invoice.deleteMany({ where: { id: { in: iids } } });
  await db.revision.deleteMany({ where: { projectId: { in: pids } } });
  await db.message.deleteMany({ where: { projectId: { in: pids } } });
  await db.projectStage.deleteMany({ where: { projectId: { in: pids } } });
  await db.project.deleteMany({ where: { id: { in: pids } } });
  await db.quoteItem.deleteMany({ where: { quoteId: { in: qids } } });
  await db.quote.deleteMany({ where: { id: { in: qids } } });
  await db.enquiry.deleteMany({ where: { id: { in: enq } } });
  await db.activityLog.deleteMany({ where: { OR: [{ entityId: { in: ids } }, { actorId: { in: users } }] } });
  await db.client.deleteMany({ where: { id: { in: cids } } });
  await db.session.deleteMany({ where: { userId: { in: users } } });
  await db.loginToken.deleteMany({ where: { userId: { in: users } } });
  await db.user.deleteMany({ where: { id: { in: users } } });
  if (ids.length) {
    const like = ids.map((id) => ({ dedupeKey: { contains: id } }));
    await db.job.deleteMany({ where: { OR: like } });
    await db.whatsAppMessage.deleteMany({ where: { OR: like } });
    await db.emailOutbox.deleteMany({ where: { OR: ids.map((id) => ({ idempotencyKey: { contains: id } })) } });
  }
  await db.emailOutbox.deleteMany({ where: { to: { in: [CLIENT, ADMIN] } } });
  console.log(`e2e clean-up: removed ${cids.length} client(s), ${pids.length} project(s), ${iids.length} invoice(s), ${pays.length} payment(s)`);
  await db.$disconnect();
})();
