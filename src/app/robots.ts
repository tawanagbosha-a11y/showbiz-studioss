import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/portal", "/styleguide", "/api"] },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
