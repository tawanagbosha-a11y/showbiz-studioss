"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { normalizePhone } from "@/lib/phone";

const opt = (max: number) => z.string().trim().max(max).transform((v) => v || null);

const clientSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2, "Name is too short").max(120),
  company: opt(120),
  industry: z.enum(["SPORTS", "FASHION", "CORPORATE", "OTHER"]),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: opt(30),
  whatsapp: opt(30),
  country: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Country: 2-letter code, e.g. ZW"),
  city: opt(80),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Currency: 3-letter code, e.g. USD"),
  source: opt(80),
  tags: z.string().max(400).transform((v) => [...new Set(v.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20)),
});

export async function updateClient(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("client.updated", "client", async () => {
    const d = clientSchema.parse(Object.fromEntries(f));
    const phone = d.phone ? normalizePhone(d.phone, d.country) : null;
    if (d.phone && !phone) throw new AdminError("Phone number doesn't look right.");
    const whatsapp = d.whatsapp ? normalizePhone(d.whatsapp, d.country) : null;
    if (d.whatsapp && !whatsapp) throw new AdminError("WhatsApp number doesn't look right.");
    const current = await db.client.findFirst({ where: { id: d.id, deletedAt: null } });
    if (!current) throw new AdminError("Client not found.");
    if (d.email !== current.email) {
      const taken = await db.client.findFirst({ where: { email: d.email, NOT: { id: d.id } } });
      const takenUser = await db.user.findFirst({ where: { email: d.email, NOT: { id: current.userId ?? "" } } });
      if (taken || takenUser) throw new AdminError("Another account already uses that email.");
    }
    await db.$transaction(async (tx) => {
      await tx.client.update({ where: { id: d.id }, data: { ...d, phone, whatsapp, id: undefined } });
      // Portal login follows the client's email
      if (current.userId && d.email !== current.email) await tx.user.update({ where: { id: current.userId }, data: { email: d.email } });
    });
    const changed = (Object.keys(d) as (keyof typeof d)[]).filter((k) => k !== "id" && JSON.stringify(d[k]) !== JSON.stringify(current[k as keyof typeof current]));
    return { id: d.id, message: "Saved.", meta: { clientId: current.clientId, changed } };
  });
}

export async function saveClientNotes(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("client.notes_updated", "client", async () => {
    const id = z.string().min(1).parse(f.get("id"));
    const notes = z.string().max(10_000).parse(f.get("notes") ?? "").trim();
    const c = await db.client.update({ where: { id }, data: { notes: notes || null } });
    return { id, message: "Notes saved.", meta: { clientId: c.clientId } };
  });
}
