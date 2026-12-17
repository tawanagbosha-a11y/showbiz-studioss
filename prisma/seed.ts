/**
 * Seed: services, rates and business settings for a NEW database.
 * Creates missing rows only (never overwrites), so edits made in /admin/rates are safe.
 *
 * Real rates (supplied 9 Dec 2026): logo $500, poster $100, custom animation $200, video editing $5,000.
 * Placeholders (isPlaceholder = true, inactive until you set them): rush fee, extra revision.
 * Exchange rates and tax are PLACEHOLDERS: set them in /admin/rates before launch.
 */
import { PrismaClient, Industry, RateKind } from "@prisma/client";

const db = new PrismaClient();

const services: { slug: string; name: string; industry: Industry | null }[] = [
  { slug: "brand-identity", name: "Logo & Brand Identity", industry: null },
  { slug: "print", name: "Posters, Flyers & Print", industry: null },
  { slug: "animation", name: "Custom Animations", industry: null },
  { slug: "video-editing", name: "Video Editing", industry: null },
  { slug: "social-content", name: "Social Media Content", industry: null },
  { slug: "sports-kits", name: "Sports Team Kits & Graphics", industry: Industry.SPORTS },
  { slug: "fashion-lookbook", name: "Fashion Lookbooks", industry: Industry.FASHION },
  { slug: "corporate-refresh", name: "Corporate Brand Refresh", industry: Industry.CORPORATE },
];

type RateSeed = {
  code: string;
  name: string;
  kind: RateKind;
  service?: string;
  priceUsdMinor: number;
  percentBps?: number;
  allowQuantity?: boolean;
  maxQuantity?: number;
  revisionLimit?: number;
  isPlaceholder: boolean;
  priceIsFrom?: boolean;
  active: boolean;
  description?: string;
};

const rates: RateSeed[] = [
  { code: "logo-design", name: "Logo design", kind: RateKind.BASE, service: "brand-identity", priceUsdMinor: 50_000, revisionLimit: 2, isPlaceholder: false, active: true, description: "A custom logo with colour and mono versions." },
  { code: "poster", name: "Poster design", kind: RateKind.BASE, service: "print", priceUsdMinor: 10_000, allowQuantity: true, maxQuantity: 50, revisionLimit: 2, isPlaceholder: false, active: true, description: "Print-ready and social versions. Price per poster." },
  { code: "custom-animation", name: "Custom animation", kind: RateKind.BASE, service: "animation", priceUsdMinor: 20_000, allowQuantity: true, maxQuantity: 20, revisionLimit: 2, isPlaceholder: false, active: true, description: "A short custom animation, e.g. logo reveal or match-day motion. Price per animation." },
  { code: "video-editing", name: "Video editing", kind: RateKind.BASE, service: "video-editing", priceUsdMinor: 500_000, revisionLimit: 2, isPlaceholder: false, priceIsFrom: true, active: true, description: "Editing, colour and sound for your footage." },
  // Not priced yet: inactive until you set a real price in /admin/rates
  { code: "rush-fee", name: "Rush delivery", kind: RateKind.RUSH_FEE, priceUsdMinor: 0, percentBps: 2500, isPlaceholder: true, active: false, description: "Faster than standard turnaround. % of the project total." },
  { code: "extra-revision", name: "Extra revision round", kind: RateKind.EXTRA_REVISION, priceUsdMinor: 0, isPlaceholder: true, active: false },
];

const settings: Record<string, unknown> = {
  depositPercent: 50,
  quoteValidityDays: 3,
  depositRefundable: false,
  // 1 USD = rate. PLACEHOLDER values: set real rates in /admin/rates before launch.
  currencies: {
    USD: { rate: 1, placeholder: false },
    ZAR: { rate: 18, placeholder: true },
    BWP: { rate: 13.5, placeholder: true },
    ZMW: { rate: 25, placeholder: true },
    NAD: { rate: 18, placeholder: true },
    ZWG: { rate: 27, placeholder: true },
    MZN: { rate: 64, placeholder: true },
  },
  // Default display currency per country (visitor can change it)
  countryCurrency: { ZW: "USD", ZA: "ZAR", BW: "BWP", ZM: "ZMW", NA: "NAD", MZ: "MZN" },
  // Tax in basis points (1550 = 15.5%). 0 until confirmed with an accountant.
  taxByCountry: {
    ZW: { name: "VAT", rateBps: 0 },
    ZA: { name: "VAT", rateBps: 0 },
    BW: { name: "VAT", rateBps: 0 },
    ZM: { name: "VAT", rateBps: 0 },
    NA: { name: "VAT", rateBps: 0 },
    MZ: { name: "IVA", rateBps: 0 },
  },
  taxPlaceholder: true,
};

async function main() {
  const serviceIds = new Map<string, string>();
  for (const [i, s] of services.entries()) {
    const row = await db.service.upsert({ where: { slug: s.slug }, update: {}, create: { ...s, sortOrder: i } });
    serviceIds.set(s.slug, row.id);
  }
  for (const [i, r] of rates.entries()) {
    const { service, ...data } = r;
    await db.rate.upsert({
      where: { code: r.code },
      update: {},
      create: { ...data, sortOrder: i, serviceId: service ? serviceIds.get(service) : undefined },
    });
  }
  for (const [key, value] of Object.entries(settings)) {
    await db.setting.upsert({ where: { key }, update: {}, create: { key, value: value as object } });
  }
  console.log(`Seeded ${services.length} services, ${rates.length} rates, ${Object.keys(settings).length} settings.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
