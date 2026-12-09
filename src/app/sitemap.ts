import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/seo";

const routes = ["", "/services", "/sports", "/fashion", "/corporate", "/work", "/about", "/pricing", "/contact", "/quote", "/terms", "/privacy"];

export default function sitemap(): MetadataRoute.Sitemap {
  return routes.map((r) => ({
    url: `${siteUrl}${r}`,
    changeFrequency: r === "" || r === "/work" ? "weekly" : "monthly",
    priority: r === "" ? 1 : ["/terms", "/privacy"].includes(r) ? 0.3 : 0.8,
  }));
}
