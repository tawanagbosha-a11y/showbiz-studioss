import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import { formatSequenceId, nextClientId } from "@/lib/ids";

const db = new PrismaClient();
const year = new Date().getUTCFullYear();

describe("formatSequenceId", () => {
  it("pads to 4 digits", () => {
    expect(formatSequenceId("client", 2026, 1)).toBe("SBZ-2026-0001");
    expect(formatSequenceId("invoice", 2027, 42)).toBe("INV-2027-0042");
  });
  it("keeps growing past 9999", () => {
    expect(formatSequenceId("client", 2026, 10000)).toBe("SBZ-2026-10000");
  });
});

describe("nextClientId (database)", () => {
  beforeAll(() => db.sequenceCounter.deleteMany({ where: { scope: "client" } }));
  afterAll(async () => {
    await db.sequenceCounter.deleteMany({ where: { scope: "client" } });
    await db.$disconnect();
  });

  it("is sequential", async () => {
    expect(await nextClientId(db)).toBe(`SBZ-${year}-0001`);
    expect(await nextClientId(db)).toBe(`SBZ-${year}-0002`);
  });

  it("never hands out duplicates under 50 concurrent requests", async () => {
    const ids = await Promise.all(
      Array.from({ length: 50 }, () => db.$transaction((tx) => nextClientId(tx))),
    );
    expect(new Set(ids).size).toBe(50);
  });

  it("rolls back with the transaction (no gaps)", async () => {
    const before = await db.sequenceCounter.findUniqueOrThrow({
      where: { scope_year: { scope: "client", year } },
    });
    await expect(
      db.$transaction(async (tx) => {
        await nextClientId(tx);
        throw new Error("client insert failed");
      }),
    ).rejects.toThrow();
    const after = await db.sequenceCounter.findUniqueOrThrow({
      where: { scope_year: { scope: "client", year } },
    });
    expect(after.value).toBe(before.value);
  });

  it("restarts at 0001 each new year", async () => {
    expect(await nextClientId(db, new Date("2099-01-01"))).toBe("SBZ-2099-0001");
  });
});
