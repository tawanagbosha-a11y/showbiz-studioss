import type { PricingConfig, PricingRate, QuoteCalculation, QuoteLine, Selection } from "./types";

export class PricingError extends Error {
  constructor(
    public code:
      | "EMPTY"
      | "UNKNOWN_RATE"
      | "NOT_SELECTABLE"
      | "DUPLICATE"
      | "BAD_QUANTITY"
      | "ADDON_WITHOUT_SERVICE"
      | "RUSH_UNAVAILABLE"
      | "UNKNOWN_CURRENCY",
    message: string,
  ) {
    super(message);
    this.name = "PricingError";
  }
}

const SELECTABLE = new Set(["BASE", "PACKAGE", "ADDON"]);

/** USD cents → quote-currency minor units (all supported currencies use 2 decimals). */
export function convertMinor(usdMinor: number, fxRate: number): number {
  return Math.round(usdMinor * fxRate);
}

/** Percentage of an amount in basis points, rounded half-up to the minor unit. */
export function percentOf(amountMinor: number, bps: number): number {
  return Math.round((amountMinor * bps) / 10_000);
}

/** Visitor's default currency for a country, falling back to USD. */
export function currencyForCountry(config: PricingConfig, country: string): string {
  const c = config.countryCurrency[country];
  return c && config.currencies[c] ? c : "USD";
}

/**
 * THE price calculation. Pure and deterministic: same config + selection = same quote.
 * The browser runs it for the live total; the server runs it again from the database
 * and only the server's result is ever saved.
 */
export function calculateQuote(config: PricingConfig, selection: Selection): QuoteCalculation {
  if (selection.items.length === 0) throw new PricingError("EMPTY", "Choose at least one priced service.");

  const currency = selection.currency.toUpperCase();
  const fx = config.currencies[currency];
  if (!fx || !(fx.rate > 0)) throw new PricingError("UNKNOWN_CURRENCY", `Currency ${currency} is not supported.`);

  const byCode = new Map(config.rates.map((r) => [r.code, r]));
  const seen = new Set<string>();
  const chosen: { rate: PricingRate; quantity: number }[] = [];

  for (const item of selection.items) {
    const rate = byCode.get(item.code);
    if (!rate) throw new PricingError("UNKNOWN_RATE", `Unknown or inactive item: ${item.code}`);
    if (!SELECTABLE.has(rate.kind)) throw new PricingError("NOT_SELECTABLE", `${rate.name} can't be chosen directly.`);
    if (seen.has(rate.code)) throw new PricingError("DUPLICATE", `${rate.name} was chosen twice.`);
    seen.add(rate.code);
    const max = rate.allowQuantity ? rate.maxQuantity : 1;
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > max) {
      throw new PricingError("BAD_QUANTITY", `Quantity for ${rate.name} must be between 1 and ${max}.`);
    }
    chosen.push({ rate, quantity: item.quantity });
  }

  // Add-ons tied to a service need that service's base/package in the quote
  const mainServices = new Set(chosen.filter((c) => c.rate.kind !== "ADDON").map((c) => c.rate.serviceSlug));
  for (const c of chosen) {
    if (c.rate.kind === "ADDON" && c.rate.serviceSlug && !mainServices.has(c.rate.serviceSlug)) {
      throw new PricingError("ADDON_WITHOUT_SERVICE", `${c.rate.name} needs its main service in the quote.`);
    }
  }

  const lines: QuoteLine[] = [];
  const line = (rate: PricingRate, quantity: number, unitMinor: number): QuoteLine => ({
    rateId: rate.id,
    code: rate.code,
    kind: rate.kind,
    description: rate.name,
    quantity,
    unitMinor,
    totalMinor: unitMinor * quantity,
  });

  // 1. Flat-priced items, converted per unit so line totals always add up on the invoice
  for (const c of chosen.filter((c) => c.rate.percentBps == null)) {
    lines.push(line(c.rate, c.quantity, convertMinor(c.rate.priceUsdMinor, fx.rate)));
  }
  const flatSubtotal = lines.reduce((s, l) => s + l.totalMinor, 0);

  // 2. Percentage items (e.g. a % add-on), based on the flat subtotal
  for (const c of chosen.filter((c) => c.rate.percentBps != null)) {
    lines.push(line(c.rate, c.quantity, percentOf(flatSubtotal, c.rate.percentBps!)));
  }

  // 3. Rush fee
  let usesPlaceholders = fx.placeholder || chosen.some((c) => c.rate.isPlaceholder);
  if (selection.rush) {
    const rush = config.rates.find((r) => r.kind === "RUSH_FEE");
    if (!rush) throw new PricingError("RUSH_UNAVAILABLE", "Rush delivery isn't available right now.");
    const base = lines.reduce((s, l) => s + l.totalMinor, 0);
    const unit = rush.percentBps != null ? percentOf(base, rush.percentBps) : convertMinor(rush.priceUsdMinor, fx.rate);
    lines.push(line(rush, 1, unit));
    usesPlaceholders ||= rush.isPlaceholder;
  }

  const subtotalMinor = lines.reduce((s, l) => s + l.totalMinor, 0);
  const tax = config.taxByCountry[selection.country];
  const taxBps = tax?.rateBps ?? 0;
  const taxMinor = percentOf(subtotalMinor, taxBps);
  const totalMinor = subtotalMinor + taxMinor;
  const depositMinor = Math.round((totalMinor * config.depositPercent) / 100);

  const limits = chosen.map((c) => c.rate.revisionLimit).filter((n): n is number => n != null);

  return {
    currency,
    fxRate: fx.rate,
    lines,
    subtotalMinor,
    taxName: taxBps > 0 ? (tax?.name ?? "Tax") : null,
    taxBps,
    taxMinor,
    totalMinor,
    depositPercent: config.depositPercent,
    depositMinor,
    balanceMinor: totalMinor - depositMinor,
    revisionLimit: limits.length ? Math.max(...limits) : null,
    validityDays: config.quoteValidityDays,
    usesPlaceholders,
  };
}
