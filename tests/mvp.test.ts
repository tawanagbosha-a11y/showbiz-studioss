import { afterAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, refresh: () => {} }));
delete process.env.SITE_MODE; // default = MVP

const { isMvp } = await import("@/config/mode");
const { loadPricingConfig } = await import("@/lib/pricing/config");
const { launchStatus } = await import("@/lib/launch-status");
const db = new PrismaClient();
afterAll(() => db.$disconnect());

describe("MVP mode", () => {
  it("is the default", () => expect(isMvp).toBe(true));

  it("never offers a currency with a placeholder exchange rate", async () => {
    const c = await loadPricingConfig();
    expect(c.currencies.USD).toBeTruthy();
    expect(Object.values(c.currencies).every((x) => !x.placeholder)).toBe(true);
    expect(Object.values(c.countryCurrency).every((cur) => cur in c.currencies)).toBe(true);
  });

  it("reports what's needed to launch", async () => {
    const s = await launchStatus(db);
    expect(s.mode).toBe("mvp");
    expect(s.checks.map((c) => c.label)).toEqual(expect.arrayContaining(["Emails to clients", "Timed reminders (scheduler)", "Pay by transfer + proof"]));
    expect(s.checks.find((c) => c.label === "Online payments (EcoCash, cards)")?.mvp).toBe(false); // optional for the MVP
  });
});
