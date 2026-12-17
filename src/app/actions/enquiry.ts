"use server";

import { PRIVACY_VERSION } from "@/config/legal";
import { findDuplicateClients } from "@/lib/clients/onboard";
import { emit } from "@/lib/automation/events";
import { kickJobs } from "@/lib/automation/kick";
import { db } from "@/lib/db";
import { limited } from "@/lib/security/guard";
import { normalizePhone } from "@/lib/phone";
import { enquirySchema, type EnquiryState } from "@/lib/validation/enquiry";

const MAX_PER_EMAIL_PER_HOUR = 5;

export async function submitEnquiry(_prev: EnquiryState, formData: FormData): Promise<EnquiryState> {
  const raw = {
    name: formData.get("name") ?? "",
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
    company: formData.get("company") ?? "",
    industry: formData.get("industry") ?? "",
    country: formData.get("country") ?? "",
    city: formData.get("city") ?? "",
    socialHandles: formData.get("socialHandles") ?? "",
    services: formData.getAll("services").map(String),
    timeline: formData.get("timeline") ?? "",
    message: formData.get("message") ?? "",
    source: formData.get("source") ?? "",
    consent: formData.get("consent") ?? undefined,
    website: formData.get("website") ?? "",
  };

  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) {
    // Bot filled the honeypot: pretend success, store nothing
    if (parsed.error.issues.some((i) => i.path[0] === "website")) return { status: "success", firstName: "" };
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      fieldErrors[key] ??= issue.message;
    }
    const values = { ...raw } as Record<string, unknown>;
    delete values.consent;
    delete values.website;
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fieldErrors,
      values: values as Record<string, string | string[]>,
    };
  }

  const d = parsed.data;

  const busy = await limited("enquiry");
  if (busy) return { status: "error", message: busy, fieldErrors: {}, values: {} };

  const recent = await db.enquiry.count({
    where: { email: d.email, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
  if (recent >= MAX_PER_EMAIL_PER_HOUR) {
    return { status: "error", message: "We've already received several enquiries from this email. We'll be in touch soon, or WhatsApp us.", fieldErrors: {}, values: {} };
  }

  const country = d.country === "OTHER" ? "ZZ" : d.country; // ZZ = unknown/other (ISO user-assigned)
  // Returning client? Link the enquiry to them (by email only; phone matches are left for admin to confirm)
  const existing = (await findDuplicateClients(db, { email: d.email, phone: d.phone, country })).find((m) => m.reason === "email");

  const enquiry = await db.enquiry.create({
    data: {
      clientId: existing?.id,
      name: d.name,
      email: d.email,
      phone: normalizePhone(d.phone, country) ?? (d.phone || null),
      company: d.company || null,
      industry: d.industry,
      country,
      city: d.city || null,
      socialHandles: d.socialHandles,
      consentVersion: PRIVACY_VERSION,
      services: d.services,
      timeline: d.timeline || null,
      message: d.message || null,
      source: d.source || null,
      consentAt: new Date(),
    },
  });

  await db.activityLog.create({
    data: { action: "enquiry.created", entityType: "enquiry", entityId: enquiry.id, meta: { services: d.services } },
  });

  await emit(db, { type: "enquiry.created", enquiryId: enquiry.id });
  kickJobs(); // auto-reply goes out seconds after the page responds
  return { status: "success", firstName: d.name.split(" ")[0] };
}
