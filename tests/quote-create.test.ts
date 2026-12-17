import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";
import { deleteJobsFor } from "./helpers";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {} }));

const { loadPricingConfig } = await import("@/lib/pricing/config");
const { createQuoteFromRequest, quoteRequestSchema } = await import("@/lib/quotes/create");

const db = new PrismaClient();
const EMAIL = "quote-test@example.com";

const base = {
  name: "Quote Tester", email: EMAIL, phone: "+263771234567", company: "Test FC",
  industry: "SPORTS", country: "ZW", currency: "USD", rush: false, message: "", source: "", consent: true,
  items: [] as { code: string; quantity: number }[], unpricedServices: [] as string[],
};

async function cleanup() {
  const enquiries = await db.enquiry.findMany({ where: { email: EMAIL }, select: { id: true } });
  const ids = enquiries.map((e) => e.id);
  const quotes = await db.quote.findMany({ where: { enquiryId: { in: ids } }, select: { id: true } });
  await deleteJobsFor(db, [...ids, ...quotes.map((q) => q.id)]);
  await db.activityLog.deleteMany({ where: { entityId: { in: [...ids, ...quotes.map((q) => q.id)] } } });
  await db.quoteItem.deleteMany({ where: { quoteId: { in: quotes.map((q) => q.id) } } });
  await db.quote.deleteMany({ where: { id: { in: quotes.map((q) => q.id) } } });
  await db.enquiry.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(cleanup);
afterAll(async () => { await cleanup(); await db.$disconnect(); });

describe("quote creation (database)", () => {
  it("prices from the database, saves items, numbers the quote, sets 3-day validity", async () => {
    const config = await loadPricingConfig();
    const now = new Date("2026-12-09T10:00:00Z");
    const req = quoteRequestSchema.parse({ ...base, items: [{ code: "logo-design", quantity: 1 }, { code: "poster", quantity: 3 }] });
    const res = await createQuoteFromRequest(db, config, req, now);
    expect(res.kind).toBe("quote");
    if (res.kind !== "quote") return;
    expect(res.number).toMatch(/^Q-2026-\d{4}$/);

    const q = await db.quote.findUniqueOrThrow({ where: { publicToken: res.token }, include: { items: true, enquiry: true } });
    expect(q.totalMinor).toBe(80_000); // $500 + 3 × $100
    expect(q.depositMinor).toBe(40_000);
    expect(q.items).toHaveLength(2);
    expect(q.validUntil.toISOString()).toBe("2026-12-12T10:00:00.000Z");
    expect(q.status).toBe("SENT");
    expect(q.enquiry?.status).toBe("QUOTED");
    expect(q.enquiry?.consentAt).not.toBeNull();
    expect(res.token.length).toBeGreaterThanOrEqual(32);
  });

  it("ignores any price or total the browser tries to send", () => {
    const parsed = quoteRequestSchema.parse({ ...base, items: [{ code: "logo-design", quantity: 1, priceUsdMinor: 1 }], totalMinor: 1 });
    expect(parsed).not.toHaveProperty("totalMinor");
    expect(parsed.items[0]).not.toHaveProperty("priceUsdMinor");
  });

  it("rejects tampered quantities and inactive rates", async () => {
    const config = await loadPricingConfig();
    const bad1 = await createQuoteFromRequest(db, config, quoteRequestSchema.parse({ ...base, items: [{ code: "logo-design", quantity: 99 }] }));
    const bad2 = await createQuoteFromRequest(db, config, quoteRequestSchema.parse({ ...base, items: [{ code: "rush-fee", quantity: 1 }] }));
    expect(bad1.kind).toBe("error");
    expect(bad2.kind).toBe("error");
  });

  it("'priced on request' only → saved as an enquiry, no quote", async () => {
    const config = await loadPricingConfig();
    const res = await createQuoteFromRequest(db, config, quoteRequestSchema.parse({ ...base, unpricedServices: ["sports-kits"] }));
    expect(res.kind).toBe("enquiry");
    const e = await db.enquiry.findFirst({ where: { email: EMAIL, services: { has: "sports-kits" } } });
    expect(e?.status).toBe("NEW");
  });

  it("consent is required", () => {
    expect(quoteRequestSchema.safeParse({ ...base, consent: false }).success).toBe(false);
  });
});
