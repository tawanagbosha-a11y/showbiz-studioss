"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { adminAction, type AdminResult } from "@/lib/admin/action";
import { DEFAULT_EMAIL_TEXT, type EmailTemplateKey } from "@/config/business";
import { businessSchema, loadBusiness } from "@/lib/settings/business";

export async function saveBusiness(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("settings.business_updated", "setting", async () => {
    const raw = Object.fromEntries(f);
    // WhatsApp: accept "+263 78 494 8555" and keep digits only
    const d = businessSchema.parse({ ...raw, whatsapp: String(raw.whatsapp ?? "").replace(/\D/g, ""), phone: String(raw.phone ?? "").replace(/[\s()-]/g, "") });
    const before = await loadBusiness();
    await db.setting.upsert({ where: { key: "business" }, create: { key: "business", value: d }, update: { value: d } });
    const changed = (Object.keys(d) as (keyof typeof d)[]).filter((k) => d[k] !== before[k]);
    return { id: "business", message: "Saved. The website shows the new details now.", tags: ["settings"], meta: { changed } };
  });
}

const KEYS = Object.keys(DEFAULT_EMAIL_TEXT) as EmailTemplateKey[];

export async function saveEmailText(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("settings.email_text_updated", "setting", async () => {
    const out: Record<string, { subject: string; intro: string }> = {};
    for (const k of KEYS) {
      const subject = z.string().trim().max(150, "Subjects: 150 characters max").parse(f.get(`${k}.subject`) ?? "");
      const intro = z.string().trim().max(1000, "Intros: 1000 characters max").parse(f.get(`${k}.intro`) ?? "");
      // Empty = use the default wording
      if (subject || intro) out[k] = { subject, intro };
    }
    await db.setting.upsert({ where: { key: "emailTemplates" }, create: { key: "emailTemplates", value: out }, update: { value: out } });
    return { id: "emailTemplates", message: "Email wording saved. It applies to the next email sent.", meta: { customised: Object.keys(out) } };
  });
}
