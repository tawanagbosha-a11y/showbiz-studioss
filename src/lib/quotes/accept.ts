import type { PrismaClient } from "@prisma/client";
import { emit } from "@/lib/automation/events";
import { convertEnquiryToClient } from "@/lib/clients/onboard";

export type AcceptResult =
  | { ok: true; clientDbId: string; clientId: string; newClient: boolean; alreadyAccepted: boolean }
  | { ok: false; reason: "not_found" | "expired" | "declined" };

/**
 * Client accepts a quote: quote → ACCEPTED, lead → client (with SBZ ID, duplicate-safe).
 * Idempotent: accepting twice returns the same client.
 * The automation job (quote.accepted) then creates the project, deposit invoice and payment link.
 */
export async function acceptQuote(db: PrismaClient, token: string, now = new Date()): Promise<AcceptResult> {
  const quote = await db.quote.findUnique({ where: { publicToken: token } });
  if (!quote || quote.deletedAt || !quote.enquiryId) return { ok: false, reason: "not_found" };
  if (quote.status === "DECLINED") return { ok: false, reason: "declined" };

  let alreadyAccepted = quote.status === "ACCEPTED";
  if (!alreadyAccepted) {
    // Atomic: only a SENT, unexpired quote can flip to ACCEPTED
    const { count } = await db.quote.updateMany({
      where: { id: quote.id, status: "SENT", validUntil: { gt: now } },
      data: { status: "ACCEPTED", acceptedAt: now },
    });
    if (count === 0) {
      const fresh = await db.quote.findUniqueOrThrow({ where: { id: quote.id } });
      if (fresh.status !== "ACCEPTED") return { ok: false, reason: "expired" };
      alreadyAccepted = true; // accepted by a simultaneous click
    }
  }

  const { client, created } = await convertEnquiryToClient(db, quote.enquiryId, { now });
  if (quote.clientId !== client.id) await db.quote.update({ where: { id: quote.id }, data: { clientId: client.id } });
  if (!alreadyAccepted) {
    await db.activityLog.create({
      data: { action: "quote.accepted", entityType: "quote", entityId: quote.id, meta: { number: quote.number, clientId: client.clientId } },
    });
  }
  await emit(db, { type: "quote.accepted", quoteId: quote.id }); // deduped: a second click queues nothing
  return { ok: true, clientDbId: client.id, clientId: client.clientId, newClient: created, alreadyAccepted };
}
