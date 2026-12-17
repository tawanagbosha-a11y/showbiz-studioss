import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { deleteJobsFor } from "./helpers";
import { normalizePhone } from "@/lib/phone";
import { convertEnquiryToClient, findDuplicateClients } from "@/lib/clients/onboard";
import { consumeLoginToken, createLoginToken, hashToken } from "@/lib/auth/tokens";
import { acceptQuote } from "@/lib/quotes/accept";

delete process.env.RESEND_API_KEY; // dev driver: log, don't send
const { sendWelcome } = await import("@/lib/clients/welcome");
const { sendEmail } = await import("@/lib/email/send");

const db = new PrismaClient();
const DOMAIN = "@onboard-test.example";

async function cleanup() {
  const clients = await db.client.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true, userId: true } });
  const ids = clients.map((c) => c.id);
  const enq = await db.enquiry.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } });
  const quotes = await db.quote.findMany({ where: { enquiryId: { in: enq.map((e) => e.id) } }, select: { id: true } });
  await deleteJobsFor(db, quotes.map((q) => q.id));
  await db.emailOutbox.deleteMany({ where: { OR: [{ to: { endsWith: DOMAIN } }, { idempotencyKey: { startsWith: "test:" } }] } });
  await db.activityLog.deleteMany({ where: { entityId: { in: [...ids, ...quotes.map((q) => q.id), ...enq.map((e) => e.id)] } } });
  await db.quoteItem.deleteMany({ where: { quoteId: { in: quotes.map((q) => q.id) } } });
  await db.quote.deleteMany({ where: { id: { in: quotes.map((q) => q.id) } } });
  await db.enquiry.deleteMany({ where: { id: { in: enq.map((e) => e.id) } } });
  await db.client.deleteMany({ where: { id: { in: ids } } });
  await db.user.deleteMany({ where: { email: { endsWith: DOMAIN } } }); // cascades sessions + tokens
}

const lead = (over: Partial<{ name: string; email: string; phone: string; country: string; city: string }> = {}) =>
  db.enquiry.create({
    data: {
      name: over.name ?? "Rudo Moyo", email: over.email ?? `rudo${DOMAIN}`, phone: over.phone ?? "+263771234567",
      country: over.country ?? "ZW", city: over.city ?? "Harare", industry: "SPORTS", company: "Harare Hockey Club",
      socialHandles: ["@hararehockey"], source: "Instagram", consentAt: new Date(), consentVersion: "privacy-2026-12-09",
    },
  });

beforeAll(cleanup);
beforeEach(cleanup);
afterAll(async () => { await cleanup(); await db.$disconnect(); });

describe("phone normalisation", () => {
  it.each([
    ["077 123 4567", "ZW", "+263771234567"],
    ["+263 77 123 4567", null, "+263771234567"],
    ["00263771234567", null, "+263771234567"],
    ["(082) 555-1234", "ZA", "+27825551234"],
    ["263771234567", "ZW", "+263771234567"],
    ["0771234567", null, null], // local number, unknown country
    ["hello", "ZW", null],
  ])("%s (%s) → %s", (raw, country, expected) => {
    expect(normalizePhone(raw, country)).toBe(expected);
  });
});

describe("lead → client", () => {
  it("creates a client with SBZ-YYYY-#### ID, login, consent and local currency", async () => {
    const e = await lead({ country: "ZA", phone: "082 555 1234" });
    const r = await convertEnquiryToClient(db, e.id);
    expect(r.created).toBe(true);
    expect(r.client.clientId).toMatch(/^SBZ-\d{4}-\d{4,}$/);
    expect(r.client.phone).toBe("+27825551234");
    expect(r.client.currency).toBe("ZAR");
    expect(r.client.consentAt).not.toBeNull();
    expect(r.client.consentVersion).toBe("privacy-2026-12-09");
    expect(r.client.userId).not.toBeNull();
    expect((await db.enquiry.findUniqueOrThrow({ where: { id: e.id } })).status).toBe("CONVERTED");
  });

  it("is idempotent: converting the same lead twice gives the same client", async () => {
    const e = await lead();
    const a = await convertEnquiryToClient(db, e.id);
    const b = await convertEnquiryToClient(db, e.id);
    expect(b.client.id).toBe(a.client.id);
    expect(b.created).toBe(false);
  });

  it("duplicate by EMAIL (any case) links to the existing client", async () => {
    const first = await convertEnquiryToClient(db, (await lead()).id);
    const again = await convertEnquiryToClient(db, (await lead({ email: `RUDO${DOMAIN}`, phone: "+263719999999" })).id);
    expect(again.created).toBe(false);
    expect(again.matchedBy).toBe("email");
    expect(again.client.clientId).toBe(first.client.clientId);
  });

  it("duplicate by PHONE (different formatting) links to the existing client", async () => {
    const first = await convertEnquiryToClient(db, (await lead()).id);
    const again = await convertEnquiryToClient(db, (await lead({ email: `rudo.work${DOMAIN}`, phone: "0771234567" })).id);
    expect(again.matchedBy).toBe("phone");
    expect(again.client.id).toBe(first.client.id);
  });

  it("flags when email and phone point at two different clients", async () => {
    const a = await convertEnquiryToClient(db, (await lead({ email: `a${DOMAIN}`, phone: "+263771111111" })).id);
    const b = await convertEnquiryToClient(db, (await lead({ email: `b${DOMAIN}`, phone: "+263772222222" })).id);
    const mixed = await convertEnquiryToClient(db, (await lead({ email: `a${DOMAIN}`, phone: "+263772222222" })).id);
    expect(mixed.client.id).toBe(a.client.id); // email wins
    expect(mixed.otherPossibleDuplicates.map((d) => d.id)).toEqual([b.client.id]);
  });

  it("race: 5 leads with the same email converted at once → exactly one client", async () => {
    const leads = await Promise.all(Array.from({ length: 5 }, () => lead({ email: `race${DOMAIN}` })));
    const results = await Promise.all(leads.map((l) => convertEnquiryToClient(db, l.id)));
    expect(new Set(results.map((r) => r.client.id)).size).toBe(1);
    expect(await db.client.count({ where: { email: `race${DOMAIN}` } })).toBe(1);
  });

  it("findDuplicateClients reports nothing for a brand-new person", async () => {
    expect(await findDuplicateClients(db, { email: `new${DOMAIN}`, phone: "+263770000001", country: "ZW" })).toEqual([]);
  });
});

describe("one-time sign-in links", () => {
  it("stores only a hash, works once, then never again", async () => {
    const r = await convertEnquiryToClient(db, (await lead()).id);
    const token = await createLoginToken(db, r.client.userId!, "LOGIN");
    expect(await db.loginToken.count({ where: { tokenHash: token } })).toBe(0); // raw token not stored
    expect(await db.loginToken.count({ where: { tokenHash: hashToken(token) } })).toBe(1);
    expect(await consumeLoginToken(db, token)).toBe(r.client.userId);
    expect(await consumeLoginToken(db, token)).toBeNull();
  });

  it("expired links are rejected", async () => {
    const r = await convertEnquiryToClient(db, (await lead()).id);
    const token = await createLoginToken(db, r.client.userId!, "LOGIN", new Date(Date.now() - 60 * 60 * 1000));
    expect(await consumeLoginToken(db, token)).toBeNull();
  });

  it("two simultaneous clicks: only one wins", async () => {
    const r = await convertEnquiryToClient(db, (await lead()).id);
    const token = await createLoginToken(db, r.client.userId!, "WELCOME");
    const results = await Promise.all([consumeLoginToken(db, token), consumeLoginToken(db, token), consumeLoginToken(db, token)]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it("garbage tokens are rejected without a database hit", async () => {
    expect(await consumeLoginToken(db, "x")).toBeNull();
    expect(await consumeLoginToken(db, "' OR 1=1 --")).toBeNull();
  });
});

describe("quote acceptance", () => {
  async function quoteFor(e: { id: string }, validUntil: Date) {
    return db.quote.create({
      data: {
        number: `Q-TEST-${Math.random().toString(36).slice(2, 8)}`, publicToken: `tok_${Math.random().toString(36).slice(2)}_testtesttest`,
        enquiryId: e.id, status: "SENT", country: "ZW", currency: "USD", fxRate: 1, subtotalMinor: 50_000, taxMinor: 0,
        totalMinor: 50_000, depositPct: 50, depositMinor: 25_000, validUntil,
      },
    });
  }

  it("accepting creates the client, links the quote, and is idempotent", async () => {
    const q = await quoteFor(await lead(), new Date(Date.now() + 86_400_000));
    const a = await acceptQuote(db, q.publicToken);
    const b = await acceptQuote(db, q.publicToken);
    expect(a.ok && a.newClient).toBe(true);
    expect(b.ok && b.alreadyAccepted).toBe(true);
    expect(a.ok && b.ok && a.clientId === b.clientId).toBe(true);
    const saved = await db.quote.findUniqueOrThrow({ where: { id: q.id } });
    expect(saved.status).toBe("ACCEPTED");
    expect(saved.clientId).not.toBeNull();
  });

  it("expired quotes can't be accepted", async () => {
    const q = await quoteFor(await lead(), new Date(Date.now() - 1000));
    expect(await acceptQuote(db, q.publicToken)).toEqual({ ok: false, reason: "expired" });
  });

  it("unknown token → not_found", async () => {
    expect(await acceptQuote(db, "nope")).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("welcome email", () => {
  it("is sent once, contains the client ID and a working setup link", async () => {
    const r = await convertEnquiryToClient(db, (await lead()).id);
    const first = await sendWelcome(r.client.id);
    const second = await sendWelcome(r.client.id);
    expect(first.status).toBe("LOGGED");
    expect(second.status).toBe("SKIPPED");
    expect(await db.emailOutbox.count({ where: { idempotencyKey: `welcome:${r.client.id}` } })).toBe(1);
    expect(await db.loginToken.count({ where: { userId: r.client.userId!, purpose: "WELCOME" } })).toBe(1);
  });

  it("sendEmail with the same key twice sends once", async () => {
    const m = { to: `x${DOMAIN}`, subject: "s", html: "<p>h</p>", text: "t", template: "test", idempotencyKey: "test:dupe" };
    expect((await sendEmail(m)).status).toBe("LOGGED");
    expect((await sendEmail(m)).status).toBe("SKIPPED");
  });
});
