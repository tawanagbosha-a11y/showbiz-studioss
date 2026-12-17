import type { PrismaClient } from "@prisma/client";
import { addDays, loadAutomation } from "./config";
import { enqueue, type JobInput } from "./queue";

/**
 * Business events → queued jobs. emit() only writes jobs (fast, idempotent); the
 * jobs do the work later, with retries. Whether an automation is switched on is checked
 * when the job runs, so switching one off also stops jobs already queued.
 */
export type AppEvent =
  | { type: "enquiry.created"; enquiryId: string; quoteId?: string }
  | { type: "quote.sent"; quoteId: string; sentAt: Date; validUntil: Date }
  | { type: "quote.accepted"; quoteId: string }
  | { type: "invoice.sent"; invoiceId: string; dueDate: Date }
  | { type: "deposit.paid"; projectId: string; invoiceId: string }
  | { type: "payment.received"; paymentId: string }
  | { type: "payment.proof_submitted"; paymentId: string }
  | { type: "payment.proof_rejected"; paymentId: string }
  | { type: "project.stage_changed"; projectId: string; stage: string; status: string; at: Date }
  | { type: "project.delivered"; projectId: string; at: Date }
  | { type: "revision.requested"; revisionId: string; projectId: string; number: number; limit: number; isPaidExtra: boolean };

export async function jobsFor(db: PrismaClient, e: AppEvent): Promise<JobInput[]> {
  const cfg = await loadAutomation(db);
  switch (e.type) {
    case "enquiry.created":
      return [
        { type: "enquiry.auto_reply", payload: { enquiryId: e.enquiryId, quoteId: e.quoteId ?? null }, dedupeKey: `enquiry.auto_reply:${e.enquiryId}` },
        { type: "enquiry.notify_studio", payload: { enquiryId: e.enquiryId, quoteId: e.quoteId ?? null }, dedupeKey: `enquiry.notify_studio:${e.enquiryId}` },
      ];
    case "quote.sent":
      return [
        ...cfg.quoteReminderDays.map((d, i) => ({
          type: "quote.reminder", payload: { quoteId: e.quoteId, step: i + 1 }, dedupeKey: `quote.reminder:${e.quoteId}:${i + 1}`, runAt: addDays(e.sentAt, d),
        })),
        { type: "quote.expire", payload: { quoteId: e.quoteId }, dedupeKey: `quote.expire:${e.quoteId}`, runAt: e.validUntil },
      ];
    case "quote.accepted":
      return [{ type: "quote.accepted", payload: { quoteId: e.quoteId }, dedupeKey: `quote.accepted:${e.quoteId}` }];
    case "invoice.sent":
      return cfg.invoiceReminderDays.slice(0, 3).map((d, i) => ({
        type: "invoice.reminder", payload: { invoiceId: e.invoiceId, step: i + 1 }, dedupeKey: `invoice.reminder:${e.invoiceId}:${i + 1}`, runAt: addDays(e.dueDate, d),
      }));
    case "payment.received":
      return [{ type: "payment.receipt", payload: { paymentId: e.paymentId }, dedupeKey: `payment.receipt:${e.paymentId}` }];
    case "payment.proof_submitted":
      return [{ type: "payment.proof_notify", payload: { paymentId: e.paymentId }, dedupeKey: `payment.proof_notify:${e.paymentId}` }];
    case "payment.proof_rejected":
      return [{ type: "payment.proof_rejected", payload: { paymentId: e.paymentId }, dedupeKey: `payment.proof_rejected:${e.paymentId}` }];
    case "deposit.paid":
      return [{ type: "deposit.paid", payload: { projectId: e.projectId, invoiceId: e.invoiceId }, dedupeKey: `deposit.paid:${e.projectId}` }];
    case "project.stage_changed":
      // One email per stage reaching a status; flipping back and forth doesn't spam the client
      return [{ type: "project.stage_changed", payload: { projectId: e.projectId, stage: e.stage, status: e.status }, dedupeKey: `stage:${e.projectId}:${e.stage}:${e.status}`, runAt: new Date(e.at.getTime() + 60_000) }];
    case "project.delivered":
      return [
        { type: "project.delivered", payload: { projectId: e.projectId }, dedupeKey: `project.delivered:${e.projectId}` },
        { type: "review.request", payload: { projectId: e.projectId }, dedupeKey: `review.request:${e.projectId}`, runAt: addDays(e.at, cfg.reviewDelayDays) },
      ];
    case "revision.requested": {
      const out: JobInput[] = [];
      if (e.number === e.limit) out.push({ type: "revision.limit_reached", payload: { projectId: e.projectId }, dedupeKey: `revision.limit_reached:${e.projectId}` });
      if (e.isPaidExtra) out.push({ type: "revision.paid_extra", payload: { revisionId: e.revisionId }, dedupeKey: `revision.paid_extra:${e.revisionId}` });
      return out;
    }
  }
}

/** Never breaks the action that called it: a failed emit is logged, not thrown. */
export async function emit(db: PrismaClient, e: AppEvent) {
  try {
    for (const j of await jobsFor(db, e)) await enqueue(db, j);
    return true;
  } catch (err) {
    console.error(`[events] ${e.type} failed to queue`, err);
    return false;
  }
}
