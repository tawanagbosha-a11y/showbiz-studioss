import { emit } from "@/lib/automation/events";
import { randomBytes } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import { nextSequenceId } from "@/lib/ids";
import { calculateQuote, PricingError } from "@/lib/pricing/engine";
import type { PricingConfig } from "@/lib/pricing/types";
import { LAUNCH_COUNTRIES } from "@/config/locale";
import { PRIVACY_VERSION } from "@/config/legal";
import { findDuplicateClients } from "@/lib/clients/onboard";
import { normalizePhone } from "@/lib/phone";
import { socialHandles } from "@/lib/validation/socials";

const phone = z.string().trim().transform((v) => v.replace(/[\s()-]/g, ""))
  .refine((v) => v === "" || /^(\+|00)?\d{7,15}$/.test(v), "Enter a valid phone number, e.g. 077 123 4567 or +263 77 123 4567.");

/**
 * What the browser may send. Note: NO prices or totals. The server works those out itself.
 */
export const quoteRequestSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(120),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address.").max(200),
  phone,
  company: z.string().trim().max(160).default(""),
  industry: z.enum(["SPORTS", "FASHION", "CORPORATE", "OTHER"], { message: "Please choose an industry." }),
  country: z.string().trim().toUpperCase()
    .refine((c) => (LAUNCH_COUNTRIES as readonly string[]).includes(c) || c === "OTHER", "Please choose a country."),
  city: z.string().trim().max(80).default(""),
  socialHandles,
  currency: z.string().trim().toUpperCase().length(3),
  items: z.array(z.object({ code: z.string().max(60), quantity: z.number().int() })).max(30),
  unpricedServices: z.array(z.string().max(60)).max(20).default([]),
  rush: z.boolean().default(false),
  message: z.string().trim().max(4000).default(""),
  source: z.string().trim().max(120).default(""),
  consent: z.literal(true, { message: "Please agree so we can store your details and reply." }),
});

export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

export type CreateQuoteResult =
  | { kind: "quote"; token: string; number: string }
  | { kind: "enquiry" } // only "priced on request" services chosen
  | { kind: "error"; message: string; field?: string };

export async function createQuoteFromRequest(
  db: PrismaClient,
  config: PricingConfig,
  req: QuoteRequest,
  now: Date = new Date(),
): Promise<CreateQuoteResult> {
  const country = req.country === "OTHER" ? "ZZ" : req.country;

  if (req.items.length === 0 && req.unpricedServices.length === 0) {
    return { kind: "error", message: "Choose at least one service.", field: "items" };
  }

  const existing = (await findDuplicateClients(db, { email: req.email, phone: req.phone, country })).find((m) => m.reason === "email");
  const enquiryData = {
    clientId: existing?.id,
    name: req.name,
    email: req.email,
    phone: normalizePhone(req.phone, country) ?? (req.phone || null),
    company: req.company || null,
    industry: req.industry,
    country,
    city: req.city || null,
    socialHandles: req.socialHandles,
    consentVersion: PRIVACY_VERSION,
    message: req.message || null,
    source: req.source || null,
    timeline: req.rush ? "rush" : "standard",
    consentAt: now,
  };

  // Only services we don't publish prices for: save as an enquiry, we price it by hand
  if (req.items.length === 0) {
    const enquiry = await db.enquiry.create({ data: { ...enquiryData, services: req.unpricedServices } });
    await db.activityLog.create({ data: { action: "enquiry.created", entityType: "enquiry", entityId: enquiry.id } });
    await emit(db, { type: "enquiry.created", enquiryId: enquiry.id });
    return { kind: "enquiry" };
  }

  let calc;
  try {
    calc = calculateQuote(config, { items: req.items, rush: req.rush, country, currency: req.currency });
  } catch (e) {
    if (e instanceof PricingError) return { kind: "error", message: e.message, field: "items" };
    throw e;
  }

  const pricedServices = [...new Set(calc.lines.map((l) => config.rates.find((r) => r.code === l.code)?.serviceSlug).filter(Boolean) as string[])];
  const validUntil = new Date(now.getTime() + calc.validityDays * 24 * 60 * 60 * 1000);
  const token = randomBytes(24).toString("base64url");

  const quote = await db.$transaction(async (tx) => {
    const enquiry = await tx.enquiry.create({
      data: { ...enquiryData, status: "QUOTED", services: [...pricedServices, ...req.unpricedServices] },
    });
    const number = await nextSequenceId(tx, "quote", now);
    const q = await tx.quote.create({
      data: {
        number,
        publicToken: token,
        enquiryId: enquiry.id,
        clientId: existing?.id,
        status: "SENT",
        sentAt: now,
        country,
        industry: req.industry,
        rush: req.rush,
        currency: calc.currency,
        fxRate: calc.fxRate,
        subtotalMinor: calc.subtotalMinor,
        taxMinor: calc.taxMinor,
        totalMinor: calc.totalMinor,
        depositPct: calc.depositPercent,
        depositMinor: calc.depositMinor,
        revisionLimit: calc.revisionLimit,
        validUntil,
        unpricedServices: req.unpricedServices,
        notes: calc.usesPlaceholders ? "PLACEHOLDER rates or exchange rates used. Check before relying on this quote." : null,
        items: {
          create: calc.lines.map((l) => ({
            rateId: l.rateId,
            code: l.code,
            description: l.description,
            quantity: l.quantity,
            unitMinor: l.unitMinor,
            totalMinor: l.totalMinor,
          })),
        },
      },
    });
    await tx.activityLog.create({
      data: { action: "quote.created", entityType: "quote", entityId: q.id, meta: { number, totalMinor: calc.totalMinor, currency: calc.currency } },
    });
    return q;
  });

  // Auto-reply (with the quote link), studio alert, reminders and expiry
  await emit(db, { type: "enquiry.created", enquiryId: quote.enquiryId!, quoteId: quote.id });
  await emit(db, { type: "quote.sent", quoteId: quote.id, sentAt: now, validUntil });
  return { kind: "quote", token: quote.publicToken, number: quote.number };
}
