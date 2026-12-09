import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

/**
 * Cached, public read-only queries. Admin edits (Stage 7) call updateTag("rates")
 * or updateTag("portfolio") so changes show immediately.
 * If the database is unreachable the site still renders (empty lists + placeholders).
 */

export type PublicRate = {
  code: string;
  name: string;
  serviceSlug: string | null;
  priceUsdMinor: number;
  revisionLimit: number | null;
  isPlaceholder: boolean;
};

export async function getPublicRates(): Promise<PublicRate[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("rates");
  try {
    const rates = await db.rate.findMany({
      where: { active: true, deletedAt: null },
      include: { service: { select: { slug: true } } },
      orderBy: [{ service: { sortOrder: "asc" } }, { priceUsdMinor: "asc" }],
    });
    return rates.map((r) => ({
      code: r.code,
      name: r.name,
      serviceSlug: r.service?.slug ?? null,
      priceUsdMinor: r.priceUsdMinor,
      revisionLimit: r.revisionLimit,
      isPlaceholder: r.isPlaceholder,
    }));
  } catch (e) {
    console.error("getPublicRates failed", e);
    return [];
  }
}

export async function getPublicSetting<T>(key: string, fallback: T): Promise<T> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");
  try {
    const row = await db.setting.findUnique({ where: { key } });
    return (row?.value as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export type PublicPortfolioItem = {
  slug: string;
  title: string;
  clientName: string;
  industry: string;
  summary: string;
  coverImageKey: string | null;
  coverAlt: string | null;
};

/** Only items that are published AND have recorded client approval. */
export async function getPortfolio(industry?: "SPORTS" | "FASHION" | "CORPORATE"): Promise<PublicPortfolioItem[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("portfolio");
  try {
    return await db.portfolioItem.findMany({
      where: { published: true, clientApprovedAt: { not: null }, deletedAt: null, ...(industry ? { industry } : {}) },
      orderBy: { sortOrder: "asc" },
      select: { slug: true, title: true, clientName: true, industry: true, summary: true, coverImageKey: true, coverAlt: true },
    });
  } catch (e) {
    console.error("getPortfolio failed", e);
    return [];
  }
}
