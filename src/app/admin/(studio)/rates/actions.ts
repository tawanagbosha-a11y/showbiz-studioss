"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { adminAction, type AdminResult } from "@/lib/admin/action";
import { paymentSettingsSchema } from "@/lib/payments/settings";

export type { AdminResult } from "@/lib/admin/action";

// "500" or "500.00" → 50000 cents
const usd = z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter a price like 500 or 99.50").transform((v) => Math.round(Number(v) * 100));
const pct = z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage like 25").transform((v) => Math.round(Number(v) * 100)).refine((v) => v <= 10_000, "Max 100%");
const optInt = z.string().trim().transform((v) => (v === "" ? null : Number(v))).refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 1000), "Whole number");
const bool = z.string().optional().transform((v) => v === "on");
const code = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,60}$/, "Lowercase letters, numbers and dashes only");

const run = (action: string, entity: string, fn: () => Promise<{ id: string; tags: string[]; message: string }>) =>
  adminAction(action, entity, () => fn());

const rateFields = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).transform((v) => v || null),
  priceUsd: usd,
  percent: z.string().trim().transform((v) => (v === "" ? null : v)).pipe(z.union([z.null(), pct])),
  allowQuantity: bool,
  maxQuantity: z.coerce.number().int().min(1).max(1000),
  revisionLimit: optInt,
  active: bool,
  isPlaceholder: bool,
  priceIsFrom: bool,
});

export async function updateRate(_: AdminResult, f: FormData): Promise<AdminResult> {
  return run("rate.updated", "rate", async () => {
    const id = z.string().min(1).parse(f.get("id"));
    const d = rateFields.parse(Object.fromEntries(f));
    await db.rate.update({
      where: { id },
      data: {
        name: d.name, description: d.description, priceUsdMinor: d.priceUsd, percentBps: d.percent,
        allowQuantity: d.allowQuantity, maxQuantity: d.allowQuantity ? d.maxQuantity : 1,
        revisionLimit: d.revisionLimit, active: d.active, isPlaceholder: d.isPlaceholder, priceIsFrom: d.priceIsFrom,
      },
    });
    return { id, tags: ["rates"], message: `Saved ${d.name}.` };
  });
}

export async function createRate(_: AdminResult, f: FormData): Promise<AdminResult> {
  return run("rate.created", "rate", async () => {
    const d = rateFields.extend({
      code,
      kind: z.enum(["BASE", "PACKAGE", "ADDON", "RUSH_FEE", "EXTRA_REVISION"]),
      serviceSlug: z.string().trim(),
    }).parse(Object.fromEntries(f));
    const service = d.serviceSlug ? await db.service.findUnique({ where: { slug: d.serviceSlug } }) : null;
    if (["BASE", "PACKAGE"].includes(d.kind) && !service) throw new z.ZodError([{ code: "custom", path: ["serviceSlug"], message: "Services and packages need a service.", input: "" }]);
    const rate = await db.rate.create({
      data: {
        code: d.code, kind: d.kind, name: d.name, description: d.description, serviceId: service?.id,
        priceUsdMinor: d.priceUsd, percentBps: d.percent, allowQuantity: d.allowQuantity,
        maxQuantity: d.allowQuantity ? d.maxQuantity : 1, revisionLimit: d.revisionLimit,
        active: d.active, isPlaceholder: d.isPlaceholder, priceIsFrom: d.priceIsFrom, sortOrder: 100,
      },
    });
    return { id: rate.id, tags: ["rates"], message: `Added ${d.name}.` };
  });
}

export async function saveService(_: AdminResult, f: FormData): Promise<AdminResult> {
  return run("service.saved", "service", async () => {
    const d = z.object({
      slug: code,
      name: z.string().trim().min(2).max(120),
      industry: z.enum(["", "SPORTS", "FASHION", "CORPORATE", "OTHER"]).transform((v) => (v === "" ? null : v)),
      active: bool,
    }).parse(Object.fromEntries(f));
    const s = await db.service.upsert({
      where: { slug: d.slug },
      update: { name: d.name, industry: d.industry, active: d.active },
      create: { slug: d.slug, name: d.name, industry: d.industry, active: d.active, sortOrder: 100 },
    });
    return { id: s.id, tags: ["rates"], message: `Saved service ${d.name}.` };
  });
}

async function setSetting(key: string, value: unknown) {
  await db.setting.upsert({ where: { key }, update: { value: value as object }, create: { key, value: value as object } });
}

export async function saveBusinessTerms(_: AdminResult, f: FormData): Promise<AdminResult> {
  return run("settings.updated", "setting", async () => {
    const d = z.object({
      depositPercent: z.coerce.number().int().min(0).max(100),
      quoteValidityDays: z.coerce.number().int().min(1).max(365),
    }).parse(Object.fromEntries(f));
    await setSetting("depositPercent", d.depositPercent);
    await setSetting("quoteValidityDays", d.quoteValidityDays);
    return { id: "terms", tags: ["settings", "rates"], message: "Saved deposit and quote validity." };
  });
}

export async function saveCurrency(_: AdminResult, f: FormData): Promise<AdminResult> {
  return run("currency.saved", "setting", async () => {
    const d = z.object({
      code: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. KES"),
      rate: z.coerce.number().positive("Rate must be above 0").max(1_000_000),
      placeholder: bool,
      remove: bool,
    }).parse(Object.fromEntries(f));
    const row = await db.setting.findUnique({ where: { key: "currencies" } });
    const all = { ...((row?.value as Record<string, unknown>) ?? {}) };
    if (d.code === "USD" && (d.remove || d.rate !== 1)) throw new z.ZodError([{ code: "custom", path: ["code"], message: "USD is the base currency: its rate is always 1.", input: "" }]);
    if (d.remove) delete all[d.code];
    else all[d.code] = { rate: d.rate, placeholder: d.placeholder };
    await setSetting("currencies", all);
    return { id: d.code, tags: ["settings", "rates"], message: d.remove ? `Removed ${d.code}.` : `Saved ${d.code}: 1 USD = ${d.rate} ${d.code}.` };
  });
}

export async function saveCountry(_: AdminResult, f: FormData): Promise<AdminResult> {
  return run("country.saved", "setting", async () => {
    const d = z.object({
      country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use a 2-letter country code, e.g. KE"),
      currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
      taxName: z.string().trim().min(1).max(20),
      taxPercent: pct,
    }).parse(Object.fromEntries(f));
    const [cc, tax] = await Promise.all([
      db.setting.findUnique({ where: { key: "countryCurrency" } }),
      db.setting.findUnique({ where: { key: "taxByCountry" } }),
    ]);
    await setSetting("countryCurrency", { ...((cc?.value as object) ?? {}), [d.country]: d.currency });
    await setSetting("taxByCountry", { ...((tax?.value as object) ?? {}), [d.country]: { name: d.taxName, rateBps: d.taxPercent } });
    return { id: d.country, tags: ["settings", "rates"], message: `Saved ${d.country}: ${d.currency}, ${d.taxName} ${d.taxPercent / 100}%.` };
  });
}

/** Online payment fees (Paynow): what the client pays on top so the studio receives the full invoice. */
export async function savePaymentFees(_: AdminResult, f: FormData): Promise<AdminResult> {
  return run("settings.payment_fees_updated", "setting", async () => {
    const pctField = (k: string) => pct.parse(String(f.get(k) ?? "0")); // bps
    const fixed = (k: string) => z.string().trim().regex(/^\d{1,3}(\.\d{1,2})?$/, "Fixed fee: e.g. 0.50").transform((v) => Math.round(Number(v) * 100)).parse(String(f.get(k) ?? "0"));
    const value = paymentSettingsSchema.parse({
      clientPaysFee: f.get("clientPaysFee") === "on",
      mobile: { bps: pctField("mobilePct"), fixedMinor: fixed("mobileFixed") },
      card: { bps: pctField("cardPct"), fixedMinor: fixed("cardFixed") },
    });
    if (value.mobile.bps > 2000 || value.card.bps > 2000) throw new z.ZodError([{ code: "custom", path: ["pct"], message: "Fees above 20% look wrong.", input: "" }]);
    await db.setting.upsert({ where: { key: "payments" }, create: { key: "payments", value }, update: { value } });
    return { id: "payments", tags: ["settings"], message: "Payment fees saved. New payments use them straight away." };
  });
}
