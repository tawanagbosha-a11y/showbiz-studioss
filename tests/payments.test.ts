import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { deleteJobsFor } from "./helpers";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, refresh: () => {} }));
delete process.env.RESEND_API_KEY;

const { withFee, paymentSettingsSchema } = await import("@/lib/payments/settings");
const { createPaynow, paynowHash, parsePaynow, paynowStatus } = await import("@/lib/payments/paynow");
const { startOnlinePayment, handleWebhook, refreshPayment, PayError } = await import("@/lib/payments/online");
const { submitProof, reviewProof } = await import("@/lib/payments/proof");
const { recordPayment, BillingError } = await import("@/lib/admin/billing");
const { getReceipt, renderReceiptPdf } = await import("@/lib/payments/receipt");
const { runDueJobs } = await import("@/lib/automation/queue");
const { HANDLERS } = await import("@/lib/automation/handlers");
const { loadBusiness } = await import("@/lib/settings/business");

const KEY = "test-integration-key";
const BASE = "https://paynow.test";

// ---------- A fake Paynow that signs every reply the same way the real one does ----------
type Txn = { reference: string; amount: string; status: string; ref: string };
const txns = new Map<string, Txn>();
const sign = (pairs: [string, string][]) => new URLSearchParams([...pairs, ["hash", paynowHash(pairs, KEY)]]).toString();
const reply = (t: Txn, pollurl: string) => sign([["reference", t.reference], ["paynowreference", t.ref], ["amount", t.amount], ["status", t.status], ["pollurl", pollurl]]);
let lastRequest: URLSearchParams | null = null;
const fakeFetch = (async (url: string | URL, init?: RequestInit) => {
  const u = String(url);
  if (u.endsWith("/interface/initiatetransaction") || u.endsWith("/interface/remotetransaction")) {
    const body = new URLSearchParams(String(init?.body));
    lastRequest = body;
    if (parsePaynow(String(init?.body), KEY) === null) return new Response("status=Error&error=Invalid+hash", { status: 200 });
    const id = `t${txns.size + 1}`;
    txns.set(id, { reference: body.get("reference")!, amount: body.get("amount")!, status: "Sent", ref: String(9000 + txns.size) });
    const poll = `${BASE}/interface/checkpayment/?guid=${id}`;
    const extra: [string, string][] = u.includes("remote") ? [["instructions", "Dial *151# and enter your PIN"]] : [["browserurl", `${BASE}/payment/${id}`]];
    return new Response(sign([["status", "Ok"], ...extra, ["pollurl", poll]]));
  }
  if (u.startsWith(`${BASE}/interface/checkpayment/`)) {
    const id = new URL(u).searchParams.get("guid")!;
    return new Response(reply(txns.get(id)!, u));
  }
  return new Response("nope", { status: 404 });
}) as typeof fetch;
const paynow = createPaynow({ id: "1234", key: KEY, currency: "USD", baseUrl: BASE }, fakeFetch);
const pollOf = (pid: string) => db.payment.findUniqueOrThrow({ where: { id: pid } }).then((p) => p.pollUrl!);
const txnFor = async (pid: string) => txns.get(new URL(await pollOf(pid)).searchParams.get("guid")!)!;

// ---------- Pure ----------

describe("fees and the Paynow protocol", () => {
  const s = paymentSettingsSchema.parse({});
  it("client pays the fee on top so the studio nets the invoice amount", () => {
    expect(withFee(250_00, s, "mobile")).toEqual({ totalMinor: 256_42, feeMinor: 6_42 }); // ceil(25000/0.975)
    const card = withFee(250_00, s, "card");
    expect(card.totalMinor).toBe(Math.ceil((250_00 + 50) / 0.965));
    expect(card.totalMinor - Math.round(card.totalMinor * 0.035) - 50).toBeGreaterThanOrEqual(250_00 - 1);
    expect(withFee(250_00, { ...s, clientPaysFee: false }, "card")).toEqual({ totalMinor: 250_00, feeMinor: 0 });
  });
  it("hash = SHA512 of the values in order + key; tampering breaks it", () => {
    const body = sign([["status", "Paid"], ["amount", "10.00"]]);
    expect(parsePaynow(body, KEY)?.get("status")).toBe("Paid");
    expect(parsePaynow(body.replace("10.00", "1.00"), KEY)).toBeNull();
    expect(parsePaynow(body, "other-key")).toBeNull();
    expect(parsePaynow("status=Paid", KEY)).toBeNull();
  });
  it("maps Paynow statuses", () => {
    expect(paynowStatus("Paid")).toBe("paid");
    expect(paynowStatus("Awaiting Delivery")).toBe("paid");
    expect(paynowStatus("Cancelled")).toBe("failed");
    expect(paynowStatus("Sent")).toBe("pending");
  });
});

// ---------- Against the database ----------

const db = new PrismaClient();
const DOMAIN = "@pay-test.example.com";
let clientId: string, userId: string, depositId: string, balanceId: string;

async function cleanup() {
  const clients = await db.client.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const cids = clients.map((c) => c.id);
  const pids = (await db.project.findMany({ where: { clientId: { in: cids } } })).map((p) => p.id);
  const iids = (await db.invoice.findMany({ where: { clientId: { in: cids } } })).map((i) => i.id);
  const pays = (await db.payment.findMany({ where: { invoiceId: { in: iids } } })).map((p) => p.id);
  await deleteJobsFor(db, [...pids, ...iids, ...pays]);
  await db.emailOutbox.deleteMany({ where: { to: { endsWith: DOMAIN } } });
  await db.activityLog.deleteMany({ where: { entityId: { in: [...pids, ...iids, ...pays] } } });
  await db.file.deleteMany({ where: { paymentId: { in: pays } } });
  await db.payment.deleteMany({ where: { id: { in: pays } } });
  await db.invoice.deleteMany({ where: { id: { in: iids } } });
  await db.projectStage.deleteMany({ where: { projectId: { in: pids } } });
  await db.project.deleteMany({ where: { id: { in: pids } } });
  await db.client.deleteMany({ where: { id: { in: cids } } });
  await db.user.deleteMany({ where: { email: { endsWith: DOMAIN } } });
}
const stored: Record<string, Uint8Array> = {};
const put = async (k: string, d: Uint8Array) => { stored[k] = d; };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

beforeAll(async () => {
  await cleanup();
  userId = (await db.user.create({ data: { email: `tendai${DOMAIN}`, role: "CLIENT" } })).id;
  const c = await db.client.create({ data: { userId, clientId: "TEST-PAY-1", name: "Tendai Pay", email: `tendai${DOMAIN}`, phone: "+263771111111", industry: "SPORTS", country: "ZW" } });
  clientId = c.id;
  const p = await db.project.create({ data: { code: "P-PAYTEST-1", clientId, title: "Hockey kit", status: "AWAITING_DEPOSIT", revisionLimit: 2, serviceSlugs: [] } });
  depositId = (await db.invoice.create({ data: { number: "INV-PAYTEST-D", clientId, projectId: p.id, type: "DEPOSIT", status: "SENT", currency: "USD", amountMinor: 250_00, dueDate: new Date(Date.now() + 3 * 864e5) } })).id;
  balanceId = (await db.invoice.create({ data: { number: "INV-PAYTEST-B", clientId, projectId: p.id, type: "BALANCE", status: "SENT", currency: "USD", amountMinor: 250_00, dueDate: new Date(Date.now() + 3 * 864e5) } })).id;
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });

describe("online payment (Paynow)", () => {
  let pid: string;

  it("EcoCash: asks Paynow for the full amount + fee, signed, with our reference", async () => {
    const r = await startOnlinePayment(db, { clientId, invoiceNumber: "INV-PAYTEST-D", kind: "mobile", phone: "077 111 1111", mobileMethod: "ecocash" }, paynow);
    pid = r.payment.id;
    expect(r.instructions).toMatch(/PIN/);
    expect(lastRequest?.get("amount")).toBe("256.42");
    expect(lastRequest?.get("phone")).toBe("0771111111");
    expect(lastRequest?.get("method")).toBe("ecocash");
    expect(lastRequest?.get("reference")).toBe(`INV-PAYTEST-D/${pid}`);
    expect(r.payment).toMatchObject({ status: "PENDING", amountMinor: 250_00, feeMinor: 6_42, method: "MOBILE_MONEY", payerPhone: "+263771111111" });
  });

  it("refuses other clients' invoices, bad numbers and other currencies", async () => {
    const other = await db.client.create({ data: { clientId: "TEST-PAY-2", name: "Other", email: `other${DOMAIN}`, industry: "SPORTS", country: "ZW" } });
    await expect(startOnlinePayment(db, { clientId: other.id, invoiceNumber: "INV-PAYTEST-D", kind: "card" }, paynow)).rejects.toBeInstanceOf(PayError);
    await expect(startOnlinePayment(db, { clientId, invoiceNumber: "INV-PAYTEST-D", kind: "mobile", phone: "12345" }, paynow)).rejects.toThrow(/Zimbabwe mobile/);
    const zar = await db.invoice.create({ data: { number: "INV-PAYTEST-Z", clientId, type: "EXTRA", status: "SENT", currency: "ZAR", amountMinor: 100_00, dueDate: new Date() } });
    await expect(startOnlinePayment(db, { clientId, invoiceNumber: zar.number, kind: "card" }, paynow)).rejects.toThrow(/USD only/);
    await expect(startOnlinePayment(db, { clientId, invoiceNumber: "INV-PAYTEST-D", kind: "card" }, null)).rejects.toThrow(/aren't switched on/);
  });

  it("a forged webhook is rejected; a genuine one is re-checked with Paynow before anything is credited", async () => {
    const t = await txnFor(pid);
    const forged = new URLSearchParams([["reference", t.reference], ["amount", t.amount], ["status", "Paid"], ["hash", "ABC"]]).toString();
    expect((await handleWebhook(db, forged, paynow)).status).toBe(400);
    // Signed "Paid" but Paynow itself still says "Sent" → nothing credited
    const lying = sign([["reference", t.reference], ["amount", t.amount], ["paynowreference", t.ref], ["pollurl", "https://evil.example/x"], ["status", "Paid"]]);
    expect((await handleWebhook(db, lying, paynow)).result).toBe("PENDING");
    expect((await db.payment.findUniqueOrThrow({ where: { id: pid } })).status).toBe("PENDING");
  });

  it("paid: invoice PAID, project Deposit paid, receipt number, receipt + brief jobs; repeats change nothing", async () => {
    const t = await txnFor(pid);
    t.status = "Paid";
    const body = sign([["reference", t.reference], ["amount", t.amount], ["paynowreference", t.ref], ["pollurl", await pollOf(pid)], ["status", "Paid"]]);
    expect((await handleWebhook(db, body, paynow)).result).toBe("SUCCEEDED");
    expect((await handleWebhook(db, body, paynow)).result).toBe("SUCCEEDED"); // replay
    await refreshPayment(db, pid, paynow); // and the status page polling too
    const p = await db.payment.findUniqueOrThrow({ where: { id: pid } });
    expect(p.status).toBe("SUCCEEDED");
    expect(p.receiptNumber).toMatch(/^RCT-\d{4}-\d{4,}$/);
    expect(p.providerRef).toBe(t.ref);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: depositId } })).status).toBe("PAID");
    expect((await db.project.findFirstOrThrow({ where: { code: "P-PAYTEST-1" } })).status).toBe("DEPOSIT_PAID");
    expect(await db.payment.count({ where: { invoiceId: depositId, status: "SUCCEEDED" } })).toBe(1);
    expect(await db.job.count({ where: { dedupeKey: `payment.receipt:${pid}` } })).toBe(1);
    expect(await db.job.count({ where: { dedupeKey: { startsWith: "deposit.paid:" }, payload: { path: ["invoiceId"], equals: depositId } } })).toBe(1);

    // Receipt email goes out (and the studio hears about an online payment)
    await db.job.update({ where: { dedupeKey: `payment.receipt:${pid}` }, data: { runAt: new Date(Date.now() - 1000) } });
    await runDueJobs(db, HANDLERS, { limit: 50 });
    expect((await db.job.findUniqueOrThrow({ where: { dedupeKey: `payment.receipt:${pid}` } })).status).toBe("DONE");
    expect((await db.emailOutbox.findUnique({ where: { idempotencyKey: `job:payment.receipt:${pid}:studio` } }))?.status).toBe("LOGGED");
  });

  it("an amount that doesn't match what we asked for is never credited", async () => {
    const r = await startOnlinePayment(db, { clientId, invoiceNumber: "INV-PAYTEST-B", kind: "card" }, paynow);
    expect(r.redirectUrl).toMatch(/^https:\/\/paynow\.test\/payment\//);
    const t = await txnFor(r.payment.id);
    t.status = "Paid"; t.amount = "1.00";
    expect(await refreshPayment(db, r.payment.id, paynow)).toBe("FAILED");
    const p = await db.payment.findUniqueOrThrow({ where: { id: r.payment.id } });
    expect(p.note).toMatch(/Amount mismatch/);
    expect((await db.invoice.findUniqueOrThrow({ where: { id: balanceId } })).status).toBe("SENT");
  });

  it("a cancelled payment is marked failed", async () => {
    const r = await startOnlinePayment(db, { clientId, invoiceNumber: "INV-PAYTEST-B", kind: "card" }, paynow);
    (await txnFor(r.payment.id)).status = "Cancelled";
    expect(await refreshPayment(db, r.payment.id, paynow)).toBe("FAILED");
  });
});

describe("proof of payment + manual payments", () => {
  let proofId: string;

  it("client sends proof: checked file, PENDING, studio told; no more than what's due", async () => {
    const who = { clientId, userId };
    expect(await submitProof(db, who, { invoiceNumber: "INV-PAYTEST-B", method: "BANK_TRANSFER", amount: "100", reference: "FNB123" }, { name: "slip.exe", bytes: new Uint8Array([1, 2, 3]) }, put))
      .toMatchObject({ ok: false });
    expect(await submitProof(db, who, { invoiceNumber: "INV-PAYTEST-B", method: "BANK_TRANSFER", amount: "999" }, { name: "slip.png", bytes: PNG }, put))
      .toMatchObject({ ok: false });
    const r = await submitProof(db, who, { invoiceNumber: "INV-PAYTEST-B", method: "BANK_TRANSFER", amount: "100", reference: "FNB123" }, { name: "slip.png", bytes: PNG }, put);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    proofId = r.paymentId;
    const p = await db.payment.findUniqueOrThrow({ where: { id: proofId }, include: { proofFiles: true } });
    expect(p).toMatchObject({ status: "PENDING", provider: "proof", amountMinor: 100_00, reference: "FNB123" });
    expect(p.proofFiles[0]).toMatchObject({ kind: "PROOF_OF_PAYMENT", mimeType: "image/png" });
    expect(Object.keys(stored).some((k) => k.startsWith(`payments/${proofId}/`))).toBe(true);
    expect(await db.job.count({ where: { dedupeKey: `payment.proof_notify:${proofId}` } })).toBe(1);
  });

  it("studio approves once: counts, receipt; a second click is refused", async () => {
    const r = await reviewProof(db, "admin-test", proofId, "approve");
    expect(r?.receiptNumber).toMatch(/^RCT-/);
    await expect(reviewProof(db, "admin-test", proofId, "approve")).rejects.toBeInstanceOf(BillingError);
    const inv = await db.invoice.findUniqueOrThrow({ where: { id: balanceId } });
    expect(inv.status).toBe("SENT"); // part payment
  });

  it("a rejected proof needs a reason and the client is emailed", async () => {
    const r = await submitProof(db, { clientId, userId }, { invoiceNumber: "INV-PAYTEST-B", method: "MOBILE_MONEY", amount: "50" }, { name: "shot.png", bytes: PNG }, put);
    if (!r.ok) throw new Error(r.error);
    await expect(reviewProof(db, "admin-test", r.paymentId, "reject", "no")).rejects.toThrow(/why/);
    await reviewProof(db, "admin-test", r.paymentId, "reject", "No matching EcoCash payment yet");
    expect(await db.payment.findUniqueOrThrow({ where: { id: r.paymentId } })).toMatchObject({ status: "FAILED", note: "No matching EcoCash payment yet" });
    await runDueJobs(db, HANDLERS, { limit: 50 });
    expect((await db.job.findUniqueOrThrow({ where: { dedupeKey: `payment.proof_rejected:${r.paymentId}` } })).status).toBe("DONE");
  });

  it("studio records the rest by hand: reference kept, receipt given, invoice paid; PDF receipt renders", async () => {
    const r = await recordPayment(db, { invoiceId: balanceId, method: "CASH", reference: "cash at studio" });
    expect(r.payment).toMatchObject({ amountMinor: 150_00, reference: "cash at studio" });
    expect(r.payment.receiptNumber).toMatch(/^RCT-/);
    expect(r.fullyPaid).toBe(true);
    // Two cash payments with the same reference are fine now (reference isn't the provider's id)
    const rec = await getReceipt(db, r.payment.receiptNumber!, clientId);
    expect(rec).not.toBeNull();
    expect(await getReceipt(db, r.payment.receiptNumber!, "someone-else")).toBeNull();
    const pdf = await renderReceiptPdf(rec!, await loadBusiness());
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
  });
});
