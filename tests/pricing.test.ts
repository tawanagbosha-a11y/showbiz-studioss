import { describe, expect, it } from "vitest";
import { calculateQuote, convertMinor, currencyForCountry, percentOf, PricingError } from "@/lib/pricing/engine";
import type { PricingConfig, PricingRate } from "@/lib/pricing/types";

const rate = (r: Partial<PricingRate> & Pick<PricingRate, "code" | "priceUsdMinor">): PricingRate => ({
  id: r.code, name: r.code, description: null, kind: "BASE", serviceSlug: null, percentBps: null,
  allowQuantity: false, maxQuantity: 1, revisionLimit: 2, isPlaceholder: false, ...r,
});

// Mirrors the real launch rates
const config: PricingConfig = {
  rates: [
    rate({ code: "logo-design", priceUsdMinor: 50_000, serviceSlug: "brand-identity" }),
    rate({ code: "poster", priceUsdMinor: 10_000, serviceSlug: "print", allowQuantity: true, maxQuantity: 50 }),
    rate({ code: "custom-animation", priceUsdMinor: 20_000, serviceSlug: "animation", allowQuantity: true, maxQuantity: 20, revisionLimit: 3 }),
    rate({ code: "video-editing", priceUsdMinor: 500_000, serviceSlug: "video-editing" }),
    rate({ code: "logo-pack", kind: "ADDON", priceUsdMinor: 5_000, serviceSlug: "brand-identity" }),
    rate({ code: "priority-pct", kind: "ADDON", priceUsdMinor: 0, percentBps: 1000 }),
    rate({ code: "rush-fee", kind: "RUSH_FEE", priceUsdMinor: 0, percentBps: 2500 }),
    rate({ code: "extra-revision", kind: "EXTRA_REVISION", priceUsdMinor: 5_000 }),
  ],
  depositPercent: 50,
  quoteValidityDays: 3,
  currencies: { USD: { rate: 1, placeholder: false }, ZAR: { rate: 18.25, placeholder: true }, BWP: { rate: 13.333, placeholder: false } },
  countryCurrency: { ZW: "USD", ZA: "ZAR", BW: "BWP", MZ: "MZN" },
  taxByCountry: { ZA: { name: "VAT", rateBps: 1500 }, ZW: { name: "VAT", rateBps: 0 } },
};

const sel = (items: { code: string; quantity?: number }[], extra: Partial<{ rush: boolean; country: string; currency: string }> = {}) => ({
  items: items.map((i) => ({ code: i.code, quantity: i.quantity ?? 1 })),
  rush: false, country: "ZW", currency: "USD", ...extra,
});

describe("pricing: real launch rates in USD", () => {
  it("logo = $500, 50% deposit, 3-day validity", () => {
    const q = calculateQuote(config, sel([{ code: "logo-design" }]));
    expect(q.totalMinor).toBe(50_000);
    expect(q.depositMinor).toBe(25_000);
    expect(q.balanceMinor).toBe(25_000);
    expect(q.validityDays).toBe(3);
  });

  it("quantities multiply: 3 posters + 2 animations = $700", () => {
    const q = calculateQuote(config, sel([{ code: "poster", quantity: 3 }, { code: "custom-animation", quantity: 2 }]));
    expect(q.lines.map((l) => l.totalMinor)).toEqual([30_000, 40_000]);
    expect(q.totalMinor).toBe(70_000);
  });

  it("video editing = $5,000", () => {
    expect(calculateQuote(config, sel([{ code: "video-editing" }])).totalMinor).toBe(500_000);
  });

  it("revision limit is the most generous of the items", () => {
    expect(calculateQuote(config, sel([{ code: "logo-design" }, { code: "custom-animation" }])).revisionLimit).toBe(3);
  });
});

describe("pricing: percentages, rush and tax", () => {
  it("percentage add-on is a % of the flat subtotal", () => {
    const q = calculateQuote(config, sel([{ code: "logo-design" }, { code: "priority-pct" }]));
    expect(q.lines.find((l) => l.code === "priority-pct")!.totalMinor).toBe(5_000); // 10% of $500
    expect(q.totalMinor).toBe(55_000);
  });

  it("rush adds 25% on top of everything else", () => {
    const q = calculateQuote(config, sel([{ code: "poster", quantity: 2 }], { rush: true }));
    expect(q.lines.at(-1)!.code).toBe("rush-fee");
    expect(q.totalMinor).toBe(25_000);
  });

  it("tax uses the client's country", () => {
    const q = calculateQuote(config, sel([{ code: "logo-design" }], { country: "ZA", currency: "USD" }));
    expect(q.taxMinor).toBe(7_500);
    expect(q.taxName).toBe("VAT");
    expect(q.totalMinor).toBe(57_500);
  });

  it("no tax and no tax label when the rate is 0", () => {
    const q = calculateQuote(config, sel([{ code: "logo-design" }]));
    expect(q.taxMinor).toBe(0);
    expect(q.taxName).toBeNull();
  });
});

describe("pricing: currencies", () => {
  it("converts per unit so line totals always add up exactly", () => {
    const q = calculateQuote(config, sel([{ code: "poster", quantity: 3 }], { currency: "BWP" }));
    expect(q.lines[0].unitMinor).toBe(133_330); // $100 × 13.333
    expect(q.lines[0].totalMinor).toBe(399_990);
    expect(q.subtotalMinor).toBe(q.lines.reduce((s, l) => s + l.totalMinor, 0));
    expect(q.depositMinor + q.balanceMinor).toBe(q.totalMinor);
  });

  it("flags placeholder exchange rates", () => {
    expect(calculateQuote(config, sel([{ code: "logo-design" }], { currency: "ZAR" })).usesPlaceholders).toBe(true);
    expect(calculateQuote(config, sel([{ code: "logo-design" }])).usesPlaceholders).toBe(false);
  });

  it("picks the visitor's currency from their country, USD otherwise", () => {
    expect(currencyForCountry(config, "ZA")).toBe("ZAR");
    expect(currencyForCountry(config, "MZ")).toBe("USD"); // MZN not configured
    expect(currencyForCountry(config, "ZZ")).toBe("USD");
  });

  it("deposit + balance always equals total, even with odd cents", () => {
    for (let n = 1; n <= 20; n++) {
      const q = calculateQuote(config, sel([{ code: "poster", quantity: n }], { currency: "BWP", country: "ZA" }));
      expect(q.depositMinor + q.balanceMinor).toBe(q.totalMinor);
    }
  });
});

describe("pricing: rejects bad input (the server never trusts the browser)", () => {
  const code = (fn: () => unknown) => {
    try { fn(); } catch (e) { return (e as PricingError).code; }
    return "NO_ERROR";
  };
  it.each([
    ["empty", sel([]), "EMPTY"],
    ["unknown item", sel([{ code: "free-logo" }]), "UNKNOWN_RATE"],
    ["rush fee chosen directly", sel([{ code: "rush-fee" }]), "NOT_SELECTABLE"],
    ["extra revision chosen directly", sel([{ code: "extra-revision" }]), "NOT_SELECTABLE"],
    ["duplicate", sel([{ code: "poster" }, { code: "poster" }]), "DUPLICATE"],
    ["zero quantity", sel([{ code: "poster", quantity: 0 }]), "BAD_QUANTITY"],
    ["negative quantity", sel([{ code: "poster", quantity: -5 }]), "BAD_QUANTITY"],
    ["fractional quantity", sel([{ code: "poster", quantity: 1.5 }]), "BAD_QUANTITY"],
    ["over max quantity", sel([{ code: "poster", quantity: 51 }]), "BAD_QUANTITY"],
    ["quantity on single item", sel([{ code: "logo-design", quantity: 2 }]), "BAD_QUANTITY"],
    ["add-on without its service", sel([{ code: "logo-pack" }]), "ADDON_WITHOUT_SERVICE"],
    ["unsupported currency", sel([{ code: "logo-design" }], { currency: "EUR" }), "UNKNOWN_CURRENCY"],
  ])("%s", (_name, s, expected) => {
    expect(code(() => calculateQuote(config, s))).toBe(expected);
  });

  it("rush unavailable when no active rush rate", () => {
    const noRush = { ...config, rates: config.rates.filter((r) => r.kind !== "RUSH_FEE") };
    expect(code(() => calculateQuote(noRush, sel([{ code: "poster" }], { rush: true })))).toBe("RUSH_UNAVAILABLE");
  });
});

describe("helpers", () => {
  it("rounds half-up to the cent", () => {
    expect(convertMinor(1, 1.5)).toBe(2);
    expect(percentOf(333, 1500)).toBe(50); // 49.95 → 50
  });
});
