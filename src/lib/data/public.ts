import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

/**
 * Cached, public read-only queries. Admin edits (Stage 7) call updateTag("rates")
 * or updateTag("portfolio") so changes show immediately.
 * If the database is unreachable the site still renders (empty lists + placeholders).
 */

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
    const rows = await db.portfolioItem.findMany({
      where: { published: true, clientApprovedAt: { not: null }, deletedAt: null, ...(industry ? { industry } : {}) },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      select: { id: true, slug: true, title: true, clientName: true, industry: true, summary: true, coverImageKey: true, coverAlt: true },
    });
    // Uploaded covers live in private storage and are served by /media/portfolio/[id]
    return rows.map(({ id, coverImageKey, ...r }) => ({
      ...r,
      coverImageKey: !coverImageKey ? null : coverImageKey.startsWith("/") ? coverImageKey : `/media/portfolio/${id}`,
    }));
  } catch (e) {
    console.error("getPortfolio failed", e);
    return [];
  }
}

export type PublicTestimonial = { id: string; rating: number; body: string; credit: string; industry: string };

/** Only reviews the client agreed to publish AND the studio chose to feature. Never edited. */
export async function getTestimonials(): Promise<PublicTestimonial[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("testimonials");
  try {
    const rows = await db.review.findMany({
      where: { deletedAt: null, approvedForPublicAt: { not: null }, featuredAt: { not: null }, body: { not: null } },
      orderBy: { featuredAt: "desc" },
      take: 6,
      select: { id: true, rating: true, body: true, displayName: true, client: { select: { industry: true } } },
    });
    return rows.map((r) => ({ id: r.id, rating: r.rating, body: r.body!, credit: r.displayName || "Showbiz Studios client", industry: r.client.industry }));
  } catch (e) {
    console.error("getTestimonials failed", e);
    return [];
  }
}
