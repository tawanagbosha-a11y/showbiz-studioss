import "server-only";
import { orBuildDefault } from "@/lib/build-phase";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { DEFAULT_BUSINESS, DEFAULT_EMAIL_TEXT, type Business, type EmailTemplateKey, type EmailTemplateText } from "@/config/business";
import { db } from "@/lib/db";

export const businessSchema = z.object({
  phone: z.string().trim().regex(/^\+\d{7,15}$/, "Phone: international format, e.g. +263784948555"),
  whatsapp: z.string().trim().regex(/^\d{7,15}$/, "WhatsApp: digits only with country code, e.g. 263784948555"),
  whatsappMessage: z.string().trim().min(2).max(200),
  email: z.string().trim().email("Enter a valid email"),
  street: z.string().trim().max(120),
  suburb: z.string().trim().max(80),
  city: z.string().trim().min(1).max(80),
  country: z.string().trim().min(1).max(80),
  countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Country code: 2 letters, e.g. ZW"),
  socials: z.string().trim().max(300),
  businessRegistration: z.string().trim().max(80),
  taxNumber: z.string().trim().max(80),
  paymentInstructions: z.string().trim().max(1000),
});

/** Uncached read: used by emails, PDFs and tests. */
export async function loadBusiness(): Promise<Business> {
  const row = await db.setting.findUnique({ where: { key: "business" } });
  const saved = businessSchema.partial().safeParse(row?.value ?? {});
  return { ...DEFAULT_BUSINESS, ...(saved.success ? saved.data : {}) };
}

/** Cached read for pages (refreshed the moment Settings are saved). */
export async function getBusiness(): Promise<Business> {
  "use cache";
  cacheTag("settings");
  cacheLife("hours");
  return orBuildDefault(loadBusiness, DEFAULT_BUSINESS, "business details");
}

export async function loadEmailText(key: EmailTemplateKey): Promise<EmailTemplateText> {
  const row = await db.setting.findUnique({ where: { key: "emailTemplates" } });
  const saved = (row?.value ?? {}) as Partial<Record<EmailTemplateKey, Partial<EmailTemplateText>>>;
  const d = DEFAULT_EMAIL_TEXT[key];
  return { subject: saved[key]?.subject || d.subject, intro: saved[key]?.intro || d.intro };
}
