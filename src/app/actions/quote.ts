"use server";

import { kickJobs } from "@/lib/automation/kick";
import { db } from "@/lib/db";
import { limited } from "@/lib/security/guard";
import { loadPricingConfig } from "@/lib/pricing/config";
import { createQuoteFromRequest, quoteRequestSchema, type CreateQuoteResult } from "@/lib/quotes/create";

const MAX_PER_EMAIL_PER_HOUR = 5;

/** Called by the quote wizard. Recalculates every price from the database; the browser's total is never used. */
export async function requestQuote(input: unknown, honeypot: string): Promise<CreateQuoteResult> {
  if (honeypot) return { kind: "enquiry" }; // bot: pretend success, store nothing

  const parsed = quoteRequestSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { kind: "error", message: issue.message, field: String(issue.path[0]) };
  }

  const busy = await limited("enquiry");
  if (busy) return { kind: "error", message: busy };

  const recent = await db.enquiry.count({
    where: { email: parsed.data.email, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent >= MAX_PER_EMAIL_PER_HOUR) {
    return { kind: "error", message: "We've already received several requests from this email. We'll be in touch, or WhatsApp us." };
  }

  const config = await loadPricingConfig(); // fresh, uncached
  const r = await createQuoteFromRequest(db, config, parsed.data);
  if (r.kind !== "error") kickJobs();
  return r;
}
