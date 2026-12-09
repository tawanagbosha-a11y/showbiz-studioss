/**
 * Seed: services, PLACEHOLDER rates and default settings.
 * !! Every rate below is FAKE (isPlaceholder = true, prices end in 9.99). Replace with real [RATES]. !!
 * Safe to run repeatedly (upserts).
 */
import { PrismaClient, Industry, RateKind } from "@prisma/client";

const db = new PrismaClient();

const services = [
  { slug: "brand-identity", name: "Logo & Brand Identity", industry: null },
  { slug: "print", name: "Flyers & Print", industry: null },
  { slug: "social-content", name: "Social Media Content", industry: null },
  { slug: "sports-kits", name: "Sports Team Kits & Graphics", industry: Industry.SPORTS },
  { slug: "fashion-lookbook", name: "Fashion Lookbooks", industry: Industry.FASHION },
  { slug: "corporate-refresh", name: "Corporate Brand Refresh", industry: Industry.CORPORATE },
];

const FAKE = 9_999; // $99.99 in cents: obviously fake

async function main() {
  for (const [i, s] of services.entries()) {
    const service = await db.service.upsert({
      where: { slug: s.slug },
      update: {},
      create: { ...s, sortOrder: i },
    });
    await db.rate.upsert({
      where: { code: `${s.slug}-base` },
      update: {},
      create: {
        code: `${s.slug}-base`,
        name: `${s.name} (PLACEHOLDER PRICE)`,
        kind: RateKind.BASE,
        priceUsdMinor: FAKE,
        revisionLimit: 2,
        serviceId: service.id,
        isPlaceholder: true,
      },
    });
  }

  const extras = [
    { code: "rush-fee", name: "Rush fee (PLACEHOLDER)", kind: RateKind.RUSH_FEE },
    { code: "extra-revision", name: "Extra revision (PLACEHOLDER)", kind: RateKind.EXTRA_REVISION },
  ];
  for (const r of extras) {
    await db.rate.upsert({
      where: { code: r.code },
      update: {},
      create: { ...r, priceUsdMinor: FAKE, isPlaceholder: true },
    });
  }

  const settings: Record<string, unknown> = {
    depositPercent: 50, // PLACEHOLDER
    quoteValidityDays: 14, // PLACEHOLDER
    currencies: ["USD", "ZAR", "BWP", "ZMW", "NAD", "ZWG", "MZN"],
    taxByCountry: { ZW: 0, ZA: 0, BW: 0, ZM: 0, NA: 0, MZ: 0 }, // PLACEHOLDER: confirm with accountant
  };
  for (const [key, value] of Object.entries(settings)) {
    await db.setting.upsert({ where: { key }, update: {}, create: { key, value: value as object } });
  }

  console.log("Seeded services, PLACEHOLDER rates and settings.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
