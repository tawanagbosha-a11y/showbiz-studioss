import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { deleteJobsFor } from "./helpers";
import {
  getBilling, getDashboard, getDownloadableFile, getInvoiceForClient, getProject, markStudioMessagesRead,
} from "@/lib/portal/data";
import {
  addReferenceFiles, decideOnProof, postMessage, requestNewProject, saveBrief, submitReview, type Who,
} from "@/lib/portal/mutations";

/**
 * Two clients, Anna (A) and Ben (B), each with a full project. Every test signs in as one
 * and reaches for the other's things using real ids and codes. None of it may leak or change.
 */
const db = new PrismaClient();
const TAG = "iso-test";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

type Fixture = Awaited<ReturnType<typeof makeClient>>;
let A: Fixture, B: Fixture;

async function makeClient(letter: string) {
  const email = `${TAG}-${letter.toLowerCase()}@example.com`;
  const admin = await db.user.upsert({ where: { email: `${TAG}-admin@example.com` }, update: {}, create: { email: `${TAG}-admin@example.com`, role: "ADMIN" } });
  const user = await db.user.create({ data: { email, role: "CLIENT" } });
  const client = await db.client.create({
    data: { clientId: `TEST-${TAG}-${letter}`, userId: user.id, name: `Client ${letter}`, industry: "SPORTS", email, country: "ZW", consentAt: new Date() },
  });
  const quote = await db.quote.create({
    data: { number: `Q-${TAG}-${letter}`, publicToken: `${TAG}-token-${letter}-xxxxxxxxxxxxxxxx`, clientId: client.id, status: "ACCEPTED", country: "ZW", currency: "USD", fxRate: 1, subtotalMinor: 50000, taxMinor: 0, totalMinor: 50000, depositPct: 50, depositMinor: 25000, validUntil: new Date(Date.now() + 864e5) },
  });
  const project = await db.project.create({
    data: {
      code: `P-${TAG}-${letter}`, clientId: client.id, quoteId: quote.id, title: `Project ${letter}`, status: "DELIVERED", revisionLimit: 2,
      serviceSlugs: ["sports-kits"],
      stages: { create: ["BRIEF", "CONCEPT", "DESIGN", "REVISIONS", "FINAL", "DELIVERED"].map((name, i) => ({ name: name as never, position: i, status: "DONE" as const })) },
    },
  });
  const file = (kind: "REFERENCE" | "DELIVERABLE" | "FINAL") =>
    db.file.create({ data: { projectId: project.id, kind, storageKey: `projects/${project.id}/${kind}.png`, filename: `${kind}-${letter}.png`, mimeType: "image/png", sizeBytes: 10 } });
  const [ref, proof, final] = await Promise.all([file("REFERENCE"), file("DELIVERABLE"), file("FINAL")]);
  const deposit = await db.invoice.create({ data: { number: `INV-${TAG}-${letter}-D`, clientId: client.id, projectId: project.id, type: "DEPOSIT", status: "PAID", currency: "USD", amountMinor: 25000, dueDate: new Date(), paidAt: new Date() } });
  const balance = await db.invoice.create({ data: { number: `INV-${TAG}-${letter}-B`, clientId: client.id, projectId: project.id, type: "BALANCE", status: "SENT", currency: "USD", amountMinor: 25000, dueDate: new Date(Date.now() + 864e5) } });
  await db.payment.create({ data: { invoiceId: deposit.id, provider: "manual", method: "BANK_TRANSFER", status: "SUCCEEDED", currency: "USD", amountMinor: 25000, receivedAt: new Date() } });
  const thread = await db.message.create({ data: { projectId: project.id, authorId: admin.id, body: `Secret note for ${letter}` } });
  const who: Who = { clientId: client.id, userId: user.id };
  return { user, client, quote, project, ref, proof, final, deposit, balance, thread, who };
}

async function cleanup() {
  const clients = await db.client.findMany({ where: { email: { startsWith: TAG } }, select: { id: true } });
  const ids = clients.map((c) => c.id);
  const projects = await db.project.findMany({ where: { clientId: { in: ids } }, select: { id: true } });
  const pids = projects.map((p) => p.id);
  const invoices = await db.invoice.findMany({ where: { clientId: { in: ids } }, select: { id: true } });
  const revs = await db.revision.findMany({ where: { projectId: { in: pids } }, select: { id: true } });
  await deleteJobsFor(db, [...pids, ...revs.map((r) => r.id), ...invoices.map((i) => i.id)]);
  await db.activityLog.deleteMany({ where: { OR: [{ entityId: { in: [...pids, ...ids] } }, { actor: { email: { startsWith: TAG } } }] } });
  await db.message.deleteMany({ where: { projectId: { in: pids }, parentId: { not: null } } });
  await db.message.deleteMany({ where: { projectId: { in: pids } } });
  await db.revision.deleteMany({ where: { projectId: { in: pids } } });
  await db.review.deleteMany({ where: { clientId: { in: ids } } });
  await db.payment.deleteMany({ where: { invoiceId: { in: invoices.map((i) => i.id) } } });
  await db.invoice.deleteMany({ where: { clientId: { in: ids } } });
  await db.file.deleteMany({ where: { projectId: { in: pids } } });
  await db.project.deleteMany({ where: { id: { in: pids } } });
  await db.quote.deleteMany({ where: { clientId: { in: ids } } });
  await db.enquiry.deleteMany({ where: { clientId: { in: ids } } });
  await db.client.deleteMany({ where: { id: { in: ids } } });
  await db.user.deleteMany({ where: { email: { startsWith: TAG } } });
}

beforeAll(async () => {
  await cleanup();
  A = await makeClient("A");
  B = await makeClient("B");
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });

describe("reads: Anna sees only Anna's data", () => {
  it("dashboard lists only her projects and her balance", async () => {
    const d = await getDashboard(db, A.client.id);
    expect(d.projects.map((p) => p.code)).toEqual([A.project.code]);
    expect(d.balance).toEqual({ USD: 25000 });
    expect(JSON.stringify(d)).not.toContain(B.project.code);
  });

  it("Ben's project page is 'not found' for Anna, even with the exact code", async () => {
    expect(await getProject(db, A.client.id, B.project.code)).toBeNull();
    const own = await getProject(db, A.client.id, A.project.code);
    expect(own?.messages.map((m) => m.body)).toEqual(["Secret note for A"]);
  });

  it("Ben's files can't be downloaded by Anna, by any combination of ids", async () => {
    for (const f of [B.ref, B.proof, B.final]) {
      expect(await getDownloadableFile(db, A.client.id, B.project.code, f.id)).toBeNull(); // Ben's code + Ben's file
      expect(await getDownloadableFile(db, A.client.id, A.project.code, f.id)).toBeNull(); // Anna's code + Ben's file
    }
    expect(await getDownloadableFile(db, A.client.id, B.project.code, A.ref.id)).toBeNull(); // Ben's code + Anna's file
    expect(await getDownloadableFile(db, A.client.id, A.project.code, A.ref.id)).toMatchObject({ locked: false });
  });

  it("billing shows only her quotes, invoices and payments", async () => {
    const b = await getBilling(db, A.client.id);
    expect(b.quotes.map((q) => q.number)).toEqual([A.quote.number]);
    expect(b.invoices.map((i) => i.number).sort()).toEqual([A.balance.number, A.deposit.number].sort());
    expect(b.payments.every((p) => p.invoiceNumber.includes("-A-"))).toBe(true);
  });

  it("Ben's invoice PDF data is 'not found' for Anna", async () => {
    expect(await getInvoiceForClient(db, A.client.id, B.deposit.number)).toBeNull();
    expect(await getInvoiceForClient(db, A.client.id, A.deposit.number)).not.toBeNull();
  });

  it("marking messages read can't touch Ben's messages", async () => {
    await markStudioMessagesRead(db, A.client.id, B.project.id);
    expect((await db.message.findUniqueOrThrow({ where: { id: B.thread.id } })).readAt).toBeNull();
  });
});

describe("writes: Anna can't change anything of Ben's", () => {
  it("can't approve or reject Ben's designs", async () => {
    expect((await decideOnProof(db, A.who, B.proof.id, "APPROVED", "")).ok).toBe(false);
    expect((await decideOnProof(db, A.who, B.proof.id, "CHANGES_REQUESTED", "make it red")).ok).toBe(false);
    const p = await db.file.findUniqueOrThrow({ where: { id: B.proof.id } });
    expect(p.decision).toBeNull();
    expect((await db.project.findUniqueOrThrow({ where: { id: B.project.id } })).revisionsUsed).toBe(0);
  });

  it("can't post into Ben's project, or reply into Ben's thread from her own project", async () => {
    expect((await postMessage(db, A.who, B.project.code, "hello")).ok).toBe(false);
    expect((await postMessage(db, A.who, A.project.code, "sneaky reply", B.thread.id)).ok).toBe(false);
    expect(await db.message.count({ where: { projectId: B.project.id } })).toBe(1);
  });

  it("can't upload into Ben's project", async () => {
    const puts: string[] = [];
    const r = await addReferenceFiles(db, A.who, B.project.code, [{ name: "x.png", bytes: PNG }], async (k) => { puts.push(k); });
    expect(r.ok).toBe(false);
    expect(puts).toEqual([]); // nothing even written to storage
  });

  it("can't fill in Ben's brief or review Ben's project", async () => {
    expect((await saveBrief(db, A.who, B.project.code, { q__general__goal: "hijack" }, false)).ok).toBe(false);
    expect((await submitReview(db, A.who, B.project.code, { rating: 1, publish: true })).ok).toBe(false);
    expect(await db.review.count({ where: { projectId: B.project.id } })).toBe(0);
    expect((await db.project.findUniqueOrThrow({ where: { id: B.project.id } })).brief).toBeNull();
  });

  it("a new-project request is always filed under her own client record", async () => {
    const r = await requestNewProject(db, A.who, { services: ["brand-identity"], message: "New logo for our academy" });
    expect(r.ok).toBe(true);
    const e = await db.enquiry.findUniqueOrThrow({ where: { id: (r as { enquiryId: string }).enquiryId } });
    expect(e.clientId).toBe(A.client.id);
    expect(e.email).toBe(A.client.email);
  });
});

describe("her own project works as expected", () => {
  it("final files stay locked until the balance is paid, then unlock", async () => {
    expect(await getDownloadableFile(db, A.client.id, A.project.code, A.final.id)).toEqual({ locked: true });
    await db.payment.create({ data: { invoiceId: A.balance.id, provider: "manual", method: "BANK_TRANSFER", status: "SUCCEEDED", currency: "USD", amountMinor: 25000, receivedAt: new Date() } });
    expect(await getDownloadableFile(db, A.client.id, A.project.code, A.final.id)).toMatchObject({ locked: false });
    expect((await getDashboard(db, A.client.id)).balance).toEqual({});
  });

  it("requesting changes counts revisions; the 3rd on a 2-round quote is flagged as extra; a double click counts once", async () => {
    const proofs = await Promise.all([1, 2, 3].map((n) =>
      db.file.create({ data: { projectId: A.project.id, kind: "DELIVERABLE", storageKey: `k/${n}`, filename: `v${n}.png`, mimeType: "image/png", sizeBytes: 1 } })));
    const r1 = await decideOnProof(db, A.who, proofs[0].id, "CHANGES_REQUESTED", "bigger sponsor logo");
    const twice = await Promise.all([
      decideOnProof(db, A.who, proofs[1].id, "CHANGES_REQUESTED", "swap to royal blue"),
      decideOnProof(db, A.who, proofs[1].id, "CHANGES_REQUESTED", "swap to royal blue"),
    ]);
    const r3 = await decideOnProof(db, A.who, proofs[2].id, "CHANGES_REQUESTED", "one more tweak please");
    expect(r1).toMatchObject({ ok: true, revisionNumber: 1, isPaidExtra: false });
    expect(twice.filter((r) => r.ok)).toHaveLength(1);
    expect(r3).toMatchObject({ ok: true, revisionNumber: 3, isPaidExtra: true });
    expect((await db.project.findUniqueOrThrow({ where: { id: A.project.id } })).revisionsUsed).toBe(3);
  });

  it("brief: required answers enforced on send, unknown fields ignored, can't resubmit", async () => {
    const bad = await saveBrief(db, A.who, A.project.code, { q__general__goal: "Look pro for sponsors" }, true);
    expect(bad.ok).toBe(false); // club name + sport missing
    const good = await saveBrief(db, A.who, A.project.code, {
      q__general__goal: "Look pro for sponsors", "q__sports-kits__club": "Harare Hockey Club", "q__sports-kits__sport": "Rugby",
      "q__sports-kits__colourPrimary": "#13317a", q__evil__x: "<script>", "q__sports-kits__sport2": "nope",
    }, true);
    expect(good.ok).toBe(true);
    const brief = (await db.project.findUniqueOrThrow({ where: { id: A.project.id } })).brief as Record<string, Record<string, string>>;
    expect(brief["sports-kits"]).toEqual({ club: "Harare Hockey Club", sport: "Rugby", colourPrimary: "#13317a" });
    expect(brief.evil).toBeUndefined();
    expect((await saveBrief(db, A.who, A.project.code, { q__general__goal: "changed" }, true)).ok).toBe(false);
  });

  it("uploads: real images accepted, renamed executables rejected", async () => {
    const puts: string[] = [];
    const put = async (k: string) => { puts.push(k); };
    expect((await addReferenceFiles(db, A.who, A.project.code, [{ name: "logo.png", bytes: PNG }], put)).ok).toBe(true);
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 1, 2, 3, 4]); // Windows .exe header
    expect((await addReferenceFiles(db, A.who, A.project.code, [{ name: "logo.png", bytes: exe }], put)).ok).toBe(false);
    expect((await addReferenceFiles(db, A.who, A.project.code, [{ name: "evil.svg", bytes: new TextEncoder().encode("<svg onload=alert(1)>") }], put)).ok).toBe(false);
    expect(puts).toHaveLength(1);
    expect(puts[0]).toMatch(new RegExp(`^projects/${A.project.id}/ref-\\d+-[0-9a-f]{12}-logo\\.png$`));
  });

  it("one review per project, only after delivery, published only if the client agrees", async () => {
    // (the revisions test above moved the project back to REVISIONS)
    expect((await submitReview(db, A.who, A.project.code, { rating: 5, publish: false })).ok).toBe(false);
    await db.project.update({ where: { id: A.project.id }, data: { status: "DELIVERED" } });
    expect((await submitReview(db, A.who, A.project.code, { rating: 5, body: "Brilliant kits", publish: false })).ok).toBe(true);
    expect((await submitReview(db, A.who, A.project.code, { rating: 4, publish: true })).ok).toBe(false);
    expect((await db.review.findUniqueOrThrow({ where: { projectId: A.project.id } })).approvedForPublicAt).toBeNull();
  });
});
