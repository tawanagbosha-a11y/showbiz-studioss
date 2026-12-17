import { z } from "zod";

/** "@showbiz, tiktok.com/@sbz instagram.com/x" → ["@showbiz", "tiktok.com/@sbz", "instagram.com/x"] (max 6). */
export const socialHandles = z
  .string()
  .trim()
  .max(500)
  .default("")
  .transform((v) => [...new Set(v.split(/[\s,;]+/).map((s) => s.replace(/^https?:\/\/(www\.)?/i, "")).filter((s) => s.length > 1 && s.length <= 100))].slice(0, 6));
