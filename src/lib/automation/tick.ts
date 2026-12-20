import "server-only";
import type { PrismaClient } from "@prisma/client";
import { loadAutomation, nextWeekly } from "./config";
import { HANDLERS } from "./handlers";
import { refreshPendingPayments } from "@/lib/payments/online";
import { sweepRateLimits } from "@/lib/security/rate-limit";
import { enqueue, releaseStale, runDueJobs } from "./queue";

/**
 * Housekeeping that doesn't hang off a single event. Safe to run any number of times.
 * - expire quotes past their date (backup for the per-quote job)
 * - mark unpaid invoices past their due date as OVERDUE
 * - make sure next week's digest is queued
 * - put jobs from a crashed worker back in the queue
 */
export async function sweep(db: PrismaClient, now = new Date()) {
  const cfg = await loadAutomation(db);
  const [stale, , quotes, invoices] = await Promise.all([
    releaseStale(db, now),
    sweepRateLimits(db, now),
    db.quote.updateMany({ where: { status: "SENT", validUntil: { lte: now }, deletedAt: null }, data: { status: "EXPIRED" } }),
    db.invoice.updateMany({ where: { status: "SENT", dueDate: { lt: now }, deletedAt: null }, data: { status: "OVERDUE" } }),
  ]);
  const at = nextWeekly(now, cfg.digestWeekday, cfg.digestHour);
  await enqueue(db, { type: "digest.weekly", payload: {}, dedupeKey: `digest.weekly:${at.toISOString().slice(0, 13)}`, runAt: at });
  return { staleReleased: stale, quotesExpired: quotes.count, invoicesOverdue: invoices.count, nextDigest: at.toISOString() };
}

/** One worker tick: housekeeping, then every job that's due. */
export async function tick(db: PrismaClient, opts: { limit?: number } = {}) {
  // Jobs first, so a quote's own expiry job (which emails the client) beats the backup sweep
  await releaseStale(db, new Date());
  const paymentsChecked = await refreshPendingPayments(db); // online payments whose webhook never came
  const ran = await runDueJobs(db, HANDLERS, { limit: opts.limit ?? 50 });
  const swept = await sweep(db);
  // Heartbeat: lets Admin and /api/health tell whether the scheduler is actually running
  const at = new Date().toISOString();
  await db.setting.upsert({ where: { key: "lastTick" }, update: { value: at }, create: { key: "lastTick", value: at } });
  return { ...swept, ...ran, paymentsChecked };
}
