"use server";

import { z } from "zod";
import { statusEvents } from "@/lib/automation/status";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { PIPELINE, PIPELINE_LABEL, statusForColumn } from "@/lib/admin/pipeline";

/** Move a card. Projects change status; leads move between Lead / Quoted or close. */
export async function moveCard(_: AdminResult, f: FormData): Promise<AdminResult> {
  const parsed = z.object({ kind: z.enum(["project", "enquiry"]), id: z.string().min(1), to: z.enum([...PIPELINE, "CLOSED", "CANCELLED"]) }).safeParse(Object.fromEntries(f));
  if (!parsed.success) return { ok: false, message: "Pick where to move it." };
  const d = parsed.data;
  if (d.kind === "project") {
    return adminAction("project.moved", "project", async () => {
      const status = d.to === "CANCELLED" ? "CANCELLED" : d.to === "CLOSED" ? null : statusForColumn(d.to);
      if (!status) throw new AdminError("A project can't go back to Lead.");
      const p = await db.project.findFirst({ where: { id: d.id, deletedAt: null } });
      if (!p) throw new AdminError("Project not found.");
      await db.project.update({ where: { id: d.id }, data: { status } });
      await statusEvents(d.id, p.status, status);
      return { id: d.id, message: `${p.code} → ${d.to === "CANCELLED" ? "Cancelled" : PIPELINE_LABEL[d.to as keyof typeof PIPELINE_LABEL]}.`, meta: { code: p.code, from: p.status, to: status } };
    });
  }
  return adminAction("lead.moved", "enquiry", async () => {
    const status = d.to === "LEAD" ? "CONTACTED" : d.to === "QUOTED" ? "QUOTED" : d.to === "CLOSED" ? "CLOSED" : null;
    if (!status) throw new AdminError("To move a lead further, create a project from its accepted quote (Projects page).");
    const e = await db.enquiry.update({ where: { id: d.id }, data: { status } });
    return { id: d.id, message: `${e.name} → ${status === "CLOSED" ? "Closed" : PIPELINE_LABEL[d.to as "LEAD" | "QUOTED"]}.`, meta: { to: status } };
  });
}
