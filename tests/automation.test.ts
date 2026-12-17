import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient, type Job } from "@prisma/client";
import { deleteJobsFor } from "./helpers";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, refresh: () => {} }));
delete process.env.RESEND_API_KEY; // emails are logged, never sent

const { nextWeekly, addDays } = await import("@/lib/automation/config");
const { enqueue, runDueJobs, retryJob, cancelJob, BACKOFF_MINUTES } = await import("@/lib/automation/queue");
const { emit, jobsFor } = await import("@/lib/automation/events");
const { clickToChat, queueWhatsApp } = await import("@/lib/automation/whatsapp");
const { HANDLERS } = await import("@/lib/automation/handlers");
const { buildDigest, digestLines } = await import("@/lib/automation/digest");
const { tick } = await import("@/lib/automation/tick");
const { loadPricingConfig } = await import("@/lib/pricing/config");
const { createQuoteFromRequest, quoteRequestSchema } = await import("@/lib/quotes/create");
const { acceptQuote } = await import("@/lib/quotes/accept");
const { recordPayment } = await import("@/lib/admin/billing");
const { setStage } = await import("@/lib/admin/projects");
const { saveBrief } = await import("@/lib/portal/mutations");

const db = new PrismaClient();
const DOMAIN = "@auto-test.example.com";
const EMAIL = `rudo${DOMAIN}`;
const PAST = new Date(Date.now() - 1000);

// ---------- Pure ----------

describe("timing helpers", () => {
  it("next Monday 08:00 Harare (06:00 UTC), never now or in the past", () => {
    expect(nextWeekly(new Date("2026-12-16T10:00:00Z"), 1, 8).toISOString()).toBe("2026-12-21T06:00:00.000Z"); // Wed → Mon
    expect(nextWeekly(new Date("2026-12-21T05:59:00Z"), 1, 8).toISOString()).toBe("2026-12-21T06:00:00.000Z"); // Mon, just before
    expect(nextWeekly(new Date("2026-12-21T06:00:00Z"), 1, 8).toISOString()).toBe("2026-12-28T06:00:00.000Z"); // Mon, on the dot → next week
    expect(nextWeekly(new Date("2026-12-20T23:30:00Z"), 1, 1).toISOString()).toBe("2026-12-27T23:00:00.000Z"); // already Mon 01:30 in Harare
  });
  it("WhatsApp click-to-chat links are prefilled and safe", () => {
    expect(clickToChat("+263 78 494 8555", "Hi & welcome?")).toBe("https://wa.me/263784948555?text=Hi%20%26%20welcome%3F");
  });
});

// ---------- Queue ----------

describe("job queue", () => {
  const T = "test:queue";
  const wipe = () => db.job.deleteMany({ where: { dedupeKey: { startsWith: T } } });
  beforeAll(wipe);
  afterAll(wipe);

  it("the same key is only ever queued once", async () => {
    await enqueue(db, { type: "test.ok", payload: {}, dedupeKey: `${T}:once` });
    await enqueue(db, { type: "test.ok", payload: { again: true }, dedupeKey: `${T}:once` });
    expect(await db.job.count({ where: { dedupeKey: `${T}:once` } })).toBe(1);
  });

  it("runs due jobs, leaves future ones, records the result", async () => {
    await enqueue(db, { type: "test.ok", payload: {}, dedupeKey: `${T}:later`, runAt: addDays(new Date(), 1) });
    const r = await runDueJobs(db, { "test.ok": async () => ({ status: "DONE", result: "fine" }) });
    expect(r.done).toBeGreaterThanOrEqual(1);
    expect(await db.job.findUnique({ where: { dedupeKey: `${T}:once` } })).toMatchObject({ status: "DONE", result: "fine", attempts: 1 });
    expect((await db.job.findUnique({ where: { dedupeKey: `${T}:later` } }))?.status).toBe("PENDING");
  });

  it("a failure retries with backoff, then gives up after maxAttempts; Retry and Cancel work", async () => {
    await enqueue(db, { type: "test.boom", payload: {}, dedupeKey: `${T}:boom`, maxAttempts: 2 });
    const boom = { "test.boom": async (): Promise<never> => { throw new Error("smtp down"); } };
    const t0 = Date.now();
    await runDueJobs(db, boom);
    const j1 = await db.job.findUniqueOrThrow({ where: { dedupeKey: `${T}:boom` } });
    expect(j1).toMatchObject({ status: "PENDING", attempts: 1, lastError: "smtp down" });
    expect(j1.runAt.getTime() - t0).toBeGreaterThanOrEqual(BACKOFF_MINUTES[0] * 60_000 - 1000);
    await runDueJobs(db, boom, { now: new Date(Date.now() + 2 * 60_000) });
    expect((await db.job.findUniqueOrThrow({ where: { dedupeKey: `${T}:boom` } })).status).toBe("FAILED");
    await retryJob(db, j1.id);
    expect(await db.job.findUniqueOrThrow({ where: { id: j1.id } })).toMatchObject({ status: "PENDING", attempts: 0, lastError: null });
    expect(await cancelJob(db, j1.id)).toBe(true);
    expect(await cancelJob(db, j1.id)).toBe(false); // already cancelled
  });

  it("two workers at once never run the same job twice", async () => {
    for (let i = 0; i < 8; i++) await enqueue(db, { type: "test.slow", payload: { i }, dedupeKey: `${T}:slow:${i}` });
    const seen: string[] = [];
    const slow = { "test.slow": async (j: Job) => { seen.push(j.id); await new Promise((r) => setTimeout(r, 30)); return { status: "DONE" as const, result: "ok" }; } };
    await Promise.all([runDueJobs(db, slow), runDueJobs(db, slow), runDueJobs(db, slow)]);
    expect(seen).toHaveLength(8);
    expect(new Set(seen).size).toBe(8);
  });
});

// ---------- The whole lifecycle ----------

const job = (key: string) => db.job.findUniqueOrThrow({ where: { dedupeKey: key } });
/** Make one job due now and run the queue. */
async function runKey(key: string) {
  await db.job.update({ where: { dedupeKey: key }, data: { runAt: PAST } });
  await runDueJobs(db, HANDLERS, { limit: 50 });
  return job(key);
}
const outbox = (key: string) => db.emailOutbox.findUnique({ where: { idempotencyKey: key } });

let savedRate: { priceUsdMinor: number; active: boolean } | null = null;
let savedAutomation: unknown = undefined;

async function cleanup() {
  const enq = await db.enquiry.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const quotes = await db.quote.findMany({ where: { enquiryId: { in: enq.map((e) => e.id) } }, select: { id: true } });
  const clients = await db.client.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const cids = clients.map((c) => c.id);
  const pids = (await db.project.findMany({ where: { clientId: { in: cids } }, select: { id: true } })).map((p) => p.id);
  const iids = (await db.invoice.findMany({ where: { clientId: { in: cids } }, select: { id: true } })).map((i) => i.id);
  const rids = (await db.revision.findMany({ where: { projectId: { in: pids } }, select: { id: true } })).map((r) => r.id);
  const all = [...enq.map((e) => e.id), ...quotes.map((q) => q.id), ...cids, ...pids, ...iids, ...rids];
  await deleteJobsFor(db, [...all, "digest.weekly:test"]);
  await db.emailOutbox.deleteMany({ where: { to: { endsWith: DOMAIN } } });
  await db.activityLog.deleteMany({ where: { entityId: { in: all } } });
  await db.payment.deleteMany({ where: { invoiceId: { in: iids } } });
  await db.invoice.deleteMany({ where: { id: { in: iids } } });
  await db.review.deleteMany({ where: { projectId: { in: pids } } });
  await db.revision.deleteMany({ where: { id: { in: rids } } });
  await db.projectStage.deleteMany({ where: { projectId: { in: pids } } });
  await db.project.deleteMany({ where: { id: { in: pids } } });
  await db.quoteItem.deleteMany({ where: { quoteId: { in: quotes.map((q) => q.id) } } });
  await db.quote.deleteMany({ where: { id: { in: quotes.map((q) => q.id) } } });
  await db.enquiry.deleteMany({ where: { id: { in: enq.map((e) => e.id) } } });
  await db.client.deleteMany({ where: { id: { in: cids } } });
  await db.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}

const request = (email = EMAIL) => quoteRequestSchema.parse({
  name: "Rudo Moyo", email, phone: "+263771234567", company: "Harare Hockey Club", industry: "SPORTS", country: "ZW",
  currency: "USD", rush: false, message: "Kits for the new season", source: "Instagram", consent: true,
  items: [{ code: "logo-design", quantity: 1 }, { code: "poster", quantity: 1 }], unpricedServices: [],
});

beforeAll(async () => {
  await cleanup();
  const rate = await db.rate.findUniqueOrThrow({ where: { code: "extra-revision" } });
  savedRate = { priceUsdMinor: rate.priceUsdMinor, active: rate.active };
  await db.rate.update({ where: { code: "extra-revision" }, data: { priceUsdMinor: 50_00, active: true } });
  savedAutomation = (await db.setting.findUnique({ where: { key: "automation" } }))?.value;
});
afterAll(async () => {
  await cleanup();
  if (savedRate) await db.rate.update({ where: { code: "extra-revision" }, data: savedRate });
  if (savedAutomation === undefined) await db.setting.deleteMany({ where: { key: "automation" } });
  else await db.setting.update({ where: { key: "automation" }, data: { value: savedAutomation as object } });
  await db.$disconnect();
});

describe("lifecycle automations", () => {
  let enquiryId: string, quoteId: string, token: string, projectId: string, depositId: string, clientDbId: string, sentAt: Date;

  it("1. new quote request: auto-reply + WhatsApp link + studio alert; reminders and expiry queued", async () => {
    const res = await createQuoteFromRequest(db, await loadPricingConfig(), request());
    expect(res.kind).toBe("quote");
    const q = await db.quote.findFirstOrThrow({ where: { enquiry: { email: EMAIL } } });
    quoteId = q.id; enquiryId = q.enquiryId!; token = q.publicToken; sentAt = q.sentAt!;

    const r1 = await job(`quote.reminder:${quoteId}:1`);
    expect(r1.runAt.toISOString()).toBe(addDays(sentAt, 2).toISOString());
    expect((await job(`quote.expire:${quoteId}`)).runAt.toISOString()).toBe(q.validUntil.toISOString());

    await runDueJobs(db, HANDLERS);
    expect(await job(`enquiry.auto_reply:${enquiryId}`)).toMatchObject({ status: "DONE", result: "emailed" });
    expect((await job(`enquiry.notify_studio:${enquiryId}`)).status).toBe("DONE");
    expect((await outbox(`job:enquiry.auto_reply:${enquiryId}`))?.status).toBe("LOGGED");
    expect((await outbox(`job:enquiry.notify_studio:${enquiryId}:studio`))?.status).toBe("LOGGED");
    const wa = await db.whatsAppMessage.findUniqueOrThrow({ where: { dedupeKey: `wa:enquiry.auto_reply:${enquiryId}` } });
    expect(wa.status).toBe("SUGGESTED");
    expect(wa.link).toMatch(/^https:\/\/wa\.me\/263771234567\?text=Hi%20Rudo/);
  });

  it("the same event twice queues nothing new and sends nothing twice", async () => {
    await emit(db, { type: "enquiry.created", enquiryId, quoteId });
    expect(await db.job.count({ where: { dedupeKey: { contains: enquiryId } } })).toBe(2);
    expect((await job(`enquiry.auto_reply:${enquiryId}`)).status).toBe("DONE");
  });

  it("2. quote reminder goes out while open; skipped once accepted", async () => {
    expect(await runKey(`quote.reminder:${quoteId}:1`)).toMatchObject({ status: "DONE", result: "emailed (reminder 1)" });
    const acc = await acceptQuote(db, token);
    expect(acc.ok).toBe(true);
    if (acc.ok) clientDbId = acc.clientDbId;
    expect(await runKey(`quote.reminder:${quoteId}:2`)).toMatchObject({ status: "SKIPPED", result: "quote is accepted" });
  });

  it("3. accepted: project with stages, deposit invoice sent, overdue reminders queued, studio told", async () => {
    await runDueJobs(db, HANDLERS);
    const j = await job(`quote.accepted:${quoteId}`);
    expect(j.status).toBe("DONE");
    const project = await db.project.findUniqueOrThrow({ where: { quoteId }, include: { stages: true, invoices: true } });
    projectId = project.id;
    expect(project.stages).toHaveLength(6);
    expect(project.status).toBe("AWAITING_DEPOSIT");
    const dep = project.invoices.find((i) => i.type === "DEPOSIT")!;
    depositId = dep.id;
    expect(dep.status).toBe("SENT");
    expect((await outbox(`job:quote.accepted:${quoteId}:deposit`))?.status).toBe("LOGGED");
    expect(await db.job.count({ where: { dedupeKey: { startsWith: `invoice.reminder:${depositId}:` } } })).toBe(3);
    expect((await outbox(`job:quote.accepted:${quoteId}:studio`))?.status).toBe("LOGGED");

    // Running the handler again (e.g. a retry) makes no second project or invoice
    await HANDLERS["quote.accepted"](j, db);
    expect(await db.project.count({ where: { quoteId } })).toBe(1);
    expect(await db.invoice.count({ where: { projectId } })).toBe(1);
  });

  it("the brief stays locked until the deposit is paid", async () => {
    const code = (await db.project.findUniqueOrThrow({ where: { id: projectId } })).code;
    const r = await saveBrief(db, { clientId: clientDbId, userId: "n/a" }, code, {}, false);
    expect(r).toEqual({ ok: false, error: "The brief opens once your deposit is paid." });
  });

  it("4. deposit paid: brief request to the client, note to the studio; deposit reminders skip", async () => {
    const r = await recordPayment(db, { invoiceId: depositId, method: "MOBILE_MONEY", reference: "EC-1" });
    expect(r.projectStatus).toBe("DEPOSIT_PAID");
    await runDueJobs(db, HANDLERS);
    expect(await job(`deposit.paid:${projectId}`)).toMatchObject({ status: "DONE", result: "emailed" });
    expect((await outbox(`job:deposit.paid:${projectId}:studio`))?.status).toBe("LOGGED");
    expect(await runKey(`invoice.reminder:${depositId}:1`)).toMatchObject({ status: "SKIPPED", result: "paid or voided" });
  });

  it("5. stage change: the client hears about the newly active stage once", async () => {
    await setStage(db, projectId, "BRIEF", "DONE", null);
    expect(await runKey(`stage:${projectId}:CONCEPT:ACTIVE`)).toMatchObject({ status: "DONE", result: "emailed" });
    expect((await runKey(`stage:${projectId}:BRIEF:DONE`)).status).toBe("SKIPPED");
  });

  it("switching an automation off stops its jobs", async () => {
    await db.setting.upsert({ where: { key: "automation" }, create: { key: "automation", value: { enabled: { stageUpdates: false } } }, update: { value: { enabled: { stageUpdates: false } } } });
    await setStage(db, projectId, "CONCEPT", "DONE", null);
    expect(await runKey(`stage:${projectId}:DESIGN:ACTIVE`)).toMatchObject({ status: "SKIPPED", result: "automation off" });
    await db.setting.update({ where: { key: "automation" }, data: { value: {} } });
  });

  it("6. revision limit reached: offer an extra round at the rates-config price; beyond it, one invoice", async () => {
    const pr = await db.project.update({ where: { id: projectId }, data: { revisionLimit: 1, revisionsUsed: 1 } });
    const r1 = await db.revision.create({ data: { projectId, number: 1, notes: "Bigger logo" } });
    await emit(db, { type: "revision.requested", revisionId: r1.id, projectId, number: 1, limit: pr.revisionLimit, isPaidExtra: false });
    expect(await runKey(`revision.limit_reached:${projectId}`)).toMatchObject({ status: "DONE", result: "emailed" });

    const r2 = await db.revision.create({ data: { projectId, number: 2, notes: "Royal blue", isPaidExtra: true } });
    await emit(db, { type: "revision.requested", revisionId: r2.id, projectId, number: 2, limit: 1, isPaidExtra: true });
    const j = await runKey(`revision.paid_extra:${r2.id}`);
    expect(j.status).toBe("DONE");
    await HANDLERS["revision.paid_extra"](j, db); // a retry
    const extras = await db.invoice.findMany({ where: { projectId, type: "EXTRA" } });
    expect(extras).toHaveLength(1);
    expect(extras[0]).toMatchObject({ amountMinor: 50_00, currency: "USD", status: "SENT" });
  });

  let balanceId: string;
  it("7. delivered: final invoice once, review request queued for 7 days later", async () => {
    await setStage(db, projectId, "DELIVERED", "DONE", null);
    expect((await db.project.findUniqueOrThrow({ where: { id: projectId } })).status).toBe("DELIVERED");
    const review = await job(`review.request:${projectId}`);
    expect(review.runAt.getTime()).toBeGreaterThan(addDays(new Date(), 6.9).getTime());
    const j = await runKey(`project.delivered:${projectId}`);
    expect(j.status).toBe("DONE");
    const bal = await db.invoice.findFirstOrThrow({ where: { projectId, type: "BALANCE" } });
    balanceId = bal.id;
    const q = await db.quote.findUniqueOrThrow({ where: { id: quoteId } });
    expect(bal.amountMinor).toBe(q.subtotalMinor - q.depositMinor);
    expect(bal.status).toBe("SENT");
    expect((await HANDLERS["project.delivered"](j, db)).status).toBe("SKIPPED");
    expect(await db.invoice.count({ where: { projectId, type: "BALANCE" } })).toBe(1);
  });

  it("8. overdue: polite reminder by email + WhatsApp; stops once paid", async () => {
    await db.invoice.update({ where: { id: balanceId }, data: { dueDate: addDays(new Date(), -2) } });
    expect(await runKey(`invoice.reminder:${balanceId}:1`)).toMatchObject({ status: "DONE", result: "emailed (reminder 1)" });
    expect(await db.whatsAppMessage.count({ where: { dedupeKey: `wa:invoice.reminder:${balanceId}:1` } })).toBe(1);
    await recordPayment(db, { invoiceId: balanceId, method: "CASH" });
    expect((await runKey(`invoice.reminder:${balanceId}:2`)).status).toBe("SKIPPED");
  });

  it("7b. review request goes once; not if they already reviewed", async () => {
    const j = await runKey(`review.request:${projectId}`);
    expect(j).toMatchObject({ status: "DONE", result: "emailed" });
    await db.review.create({ data: { projectId, clientId: clientDbId, rating: 5 } });
    expect(await HANDLERS["review.request"](j, db)).toEqual({ status: "SKIPPED", result: "already reviewed" });
  });

  it("2b. an unanswered quote expires on time and the client is told", async () => {
    const old = new Date(Date.now() - 4 * 86_400_000);
    const res = await createQuoteFromRequest(db, await loadPricingConfig(), request(`late${DOMAIN}`), old);
    expect(res.kind).toBe("quote");
    const q = await db.quote.findFirstOrThrow({ where: { enquiry: { email: `late${DOMAIN}` } } });
    await tick(db); // expiry job runs before the backup sweep
    expect((await db.quote.findUniqueOrThrow({ where: { id: q.id } })).status).toBe("EXPIRED");
    expect(await job(`quote.expire:${q.id}`)).toMatchObject({ status: "DONE", result: "expired, emailed" });
    expect(await job(`quote.reminder:${q.id}:1`)).toMatchObject({ status: "SKIPPED" });
  });

  it("jobsFor: overdue reminders follow the configured days after the due date", async () => {
    const due = new Date("2027-01-10T10:00:00Z");
    const jobs = await jobsFor(db, { type: "invoice.sent", invoiceId: "inv1", dueDate: due });
    expect(jobs.map((j) => j.runAt?.toISOString())).toEqual(["2027-01-11T10:00:00.000Z", "2027-01-17T10:00:00.000Z", "2027-01-24T10:00:00.000Z"]);
  });
});

describe("weekly digest + WhatsApp", () => {
  it("summarises pipeline, money in and owed, and stuck projects", async () => {
    const d = await buildDigest(db, new Date());
    expect(d.pipeline).toBeTypeOf("object");
    expect(Array.isArray(d.stuck)).toBe(true);
    expect(digestLines(d).join("\n")).toMatch(/Money in/i);
    await enqueue(db, { type: "digest.weekly", payload: {}, dedupeKey: "digest.weekly:test" });
    expect(await runKey("digest.weekly:test")).toMatchObject({ status: "DONE", result: "emailed" });
  });

  it("skips numbers that can't be WhatsApp'd and never duplicates a draft", async () => {
    expect(await queueWhatsApp(db, { dedupeKey: "wa:test:bad", to: "call me", body: "x", context: "t", label: "t" })).toBeNull();
    const a = await queueWhatsApp(db, { dedupeKey: `wa:test:${DOMAIN}`, to: "+263771234567", body: "Hi", context: "t", label: "t" });
    const b = await queueWhatsApp(db, { dedupeKey: `wa:test:${DOMAIN}`, to: "+263771234567", body: "Hi again", context: "t", label: "t" });
    expect(b?.id).toBe(a?.id);
    await db.whatsAppMessage.deleteMany({ where: { dedupeKey: `wa:test:${DOMAIN}` } });
  });
});
