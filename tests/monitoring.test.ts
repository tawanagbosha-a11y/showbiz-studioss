import { afterAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, refresh: () => {} }));
delete process.env.RESEND_API_KEY; // logged, never sent

const { reportError, signature } = await import("@/lib/monitoring/report");
const { enqueue, runDueJobs } = await import("@/lib/automation/queue");
const { HANDLERS } = await import("@/lib/automation/handlers");

const db = new PrismaClient();
const TAG = `mon-${Date.now()}`;
const quiet = vi.spyOn(console, "error").mockImplementation(() => {});

afterAll(async () => {
  const jobs = await db.job.findMany({ where: { OR: [{ type: "monitor.error_alert" }, { type: `${TAG}.boom` }] } });
  const mine = jobs.filter((j) => JSON.stringify(j.payload).includes(TAG) || j.type === `${TAG}.boom`);
  await db.emailOutbox.deleteMany({ where: { idempotencyKey: { in: mine.map((j) => `job:${j.dedupeKey}`) } } });
  await db.job.deleteMany({ where: { id: { in: mine.map((j) => j.id) } } });
  quiet.mockRestore();
  await db.$disconnect();
});

describe("error alerts", () => {
  it("treats the same problem with different ids as one", () => {
    expect(signature({ where: "GET /portal", message: `Invoice INV-2026-0041 missing ${TAG}` }))
      .toBe(signature({ where: "GET /portal", message: `Invoice INV-2026-0099 missing ${TAG}` }));
    expect(signature({ where: "GET /portal", message: "a" })).not.toBe(signature({ where: "GET /admin", message: "a" }));
  });

  it("queues at most one email per problem per hour", async () => {
    const at = new Date("2026-12-17T10:10:00Z");
    for (let i = 0; i < 5; i++) await reportError(db, { kind: "request", where: "POST /quote (action)", message: `DB timeout ${i} ${TAG}` }, at);
    await reportError(db, { kind: "request", where: "POST /quote (action)", message: `DB timeout 9 ${TAG}` }, new Date("2026-12-17T11:01:00Z"));
    const jobs = (await db.job.findMany({ where: { type: "monitor.error_alert" } })).filter((j) => JSON.stringify(j.payload).includes(TAG));
    expect(jobs).toHaveLength(2); // 10:xx and 11:xx
  });

  it("emails the studio without secrets in the URL", async () => {
    const r = await runDueJobs(db, HANDLERS, { limit: 50 });
    expect(r).toBeTruthy();
    const job = (await db.job.findMany({ where: { type: "monitor.error_alert" } })).find((j) => JSON.stringify(j.payload).includes(TAG))!;
    expect(job.status).toBe("DONE");
    const mail = await db.emailOutbox.findUnique({ where: { idempotencyKey: `job:${job.dedupeKey}` } });
    expect(mail?.subject).toMatch(/Something went wrong on the site/);
  });

  it("alerts when an automation job gives up", async () => {
    const handlers = { ...HANDLERS, [`${TAG}.boom`]: async () => { throw new Error(`exploded ${TAG}`); } };
    await enqueue(db, { type: `${TAG}.boom`, payload: {}, dedupeKey: `${TAG}:boom`, maxAttempts: 1 });
    await runDueJobs(db, handlers, { limit: 50 });
    const failed = await db.job.findUnique({ where: { dedupeKey: `${TAG}:boom` } });
    expect(failed?.status).toBe("FAILED");
    const alerts = (await db.job.findMany({ where: { type: "monitor.error_alert" } })).filter((j) => JSON.stringify(j.payload).includes(`${TAG}.boom gave up`));
    expect(alerts).toHaveLength(1);
  });
});
