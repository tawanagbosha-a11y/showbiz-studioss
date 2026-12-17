import { db } from "@/lib/db";
import { emit } from "./events";

/**
 * When you move a project's status by hand (project page or pipeline board),
 * fire the same automations a payment or stage change would. Deduped, so moving
 * back and forth never sends the client the same email twice.
 */
export async function statusEvents(projectId: string, from: string, to: string, now = new Date()) {
  if (from === to) return;
  if (to === "DEPOSIT_PAID" && from === "AWAITING_DEPOSIT") {
    const dep = await db.invoice.findFirst({ where: { projectId, type: "DEPOSIT", deletedAt: null }, select: { id: true } });
    await emit(db, { type: "deposit.paid", projectId, invoiceId: dep?.id ?? "manual" });
  }
  if (to === "DELIVERED") await emit(db, { type: "project.delivered", projectId, at: now });
}
