import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/seo";

export default function robots(): MetadataRoute.Robots {
  // Staging (and any non-production copy) must never be indexed
  if (process.env.APP_ENV === "staging") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/portal", "/styleguide", "/api"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
