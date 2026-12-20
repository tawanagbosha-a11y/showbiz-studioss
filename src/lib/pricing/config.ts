import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { orBuildDefault } from "@/lib/build-phase";
import { db } from "@/lib/db";
import { isMvp } from "@/config/mode";
import type { PricingConfig, PricingRate } from "./types";

const settingsSchema = z.object({
  depositPercent: z.number().int().min(0).max(100).catch(50),
  quoteValidityDays: z.number().int().min(1).max(365).catch(3),
  currencies: z.record(z.string(), z.object({ rate: z.number().positive(), placeholder: z.boolean().catch(true) })).catch({ USD: { rate: 1, placeholder: false } }),
  countryCurrency: z.record(z.string(), z.string()).catch({}),
  taxByCountry: z.record(z.string(), z.object({ name: z.string(), rateBps: z.number().int().min(0).max(10_000) })).catch({}),
});

export type ServiceOption = {
  slug: string;
  name: string;
  industry: string | null;
  rates: PricingRate[]; // active selectable rates; empty = "priced on request"
};

/** Uncached: the server uses this when it prices a quote, so it always sees the latest rates. */
export async function loadPricingConfig(): Promise<PricingConfig> {
  const [rates, settingRows] = await Promise.all([
    db.rate.findMany({
      where: { active: true, deletedAt: null, OR: [{ serviceId: null }, { service: { active: true, deletedAt: null } }] },
      include: { service: { select: { slug: true } } },
      orderBy: [{ sortOrder: "asc" }, { priceUsdMinor: "asc" }],
    }),
    db.setting.findMany({ where: { key: { in: ["depositPercent", "quoteValidityDays", "currencies", "countryCurrency", "taxByCountry"] } } }),
  ]);
  const raw = Object.fromEntries(settingRows.map((s) => [s.key, s.value]));
  const settings = settingsSchema.parse(raw);
  if (!settings.currencies.USD) settings.currencies.USD = { rate: 1, placeholder: false };
  if (isMvp) {
    // Never show a price converted at a made-up exchange rate: only currencies with real rates
    settings.currencies = Object.fromEntries(Object.entries(settings.currencies).filter(([, c]) => !c.placeholder));
    settings.countryCurrency = Object.fromEntries(Object.entries(settings.countryCurrency).filter(([, cur]) => cur in settings.currencies));
  }

  return {
    ...settings,
    rates: rates.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description,
      kind: r.kind,
      serviceSlug: r.service?.slug ?? null,
      priceUsdMinor: r.priceUsdMinor,
      percentBps: r.percentBps,
      allowQuantity: r.allowQuantity,
      maxQuantity: r.maxQuantity,
      revisionLimit: r.revisionLimit,
      isPlaceholder: r.isPlaceholder,
      priceIsFrom: r.priceIsFrom,
    })),
  };
}

const BUILD_DEFAULT_CONFIG: PricingConfig = {
  rates: [], depositPercent: 50, quoteValidityDays: 3, currencies: { USD: { rate: 1, placeholder: false } }, countryCurrency: {}, taxByCountry: {},
};

/** Cached copy for public pages and the wizard. Admin edits refresh it via updateTag("rates"). */
export async function getPricingConfig(): Promise<PricingConfig> {
  "use cache";
  cacheLife("hours");
  cacheTag("rates", "settings");
  return orBuildDefault(loadPricingConfig, BUILD_DEFAULT_CONFIG, "rates");
}

export async function getServiceOptions(): Promise<ServiceOption[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("rates");
  const [services, config] = await orBuildDefault(
    () => Promise.all([db.service.findMany({ where: { active: true, deletedAt: null }, orderBy: { sortOrder: "asc" } }), loadPricingConfig()]),
    [[], BUILD_DEFAULT_CONFIG] as [never[], PricingConfig],
    "services",
  );
  return services.map((s) => ({
    slug: s.slug,
    name: s.name,
    industry: s.industry,
    rates: config.rates.filter((r) => r.serviceSlug === s.slug && ["BASE", "PACKAGE", "ADDON"].includes(r.kind)),
  }));
}
