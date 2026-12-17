import type { Job, Prisma, PrismaClient } from "@prisma/client";

/**
 * A small, durable job queue in Postgres.
 * - enqueue() is idempotent: the dedupeKey is unique, so the same job is never queued twice.
 * - claim() uses FOR UPDATE SKIP LOCKED: several workers can run at once safely.
 * - Failures retry with backoff (1 min, 5 min, 30 min, 2 h), then the job is FAILED and shown in admin.
 */
export type JobInput = { type: string; payload: Record<string, unknown>; dedupeKey: string; runAt?: Date; maxAttempts?: number };
export type JobOutcome = { status: "DONE" | "SKIPPED"; result: string };
export type Handler = (job: Job, db: PrismaClient) => Promise<JobOutcome>;

export const BACKOFF_MINUTES = [1, 5, 30, 120];
const STALE_MINUTES = 10; // a RUNNING job older than this belongs to a worker that died

export async function enqueue(db: PrismaClient | Prisma.TransactionClient, j: JobInput) {
  // ON CONFLICT DO NOTHING via createMany(skipDuplicates): never throws on a repeat
  await db.job.createMany({
    data: [{ type: j.type, payload: j.payload as Prisma.InputJsonValue, dedupeKey: j.dedupeKey, runAt: j.runAt ?? new Date(), maxAttempts: j.maxAttempts ?? 5 }],
    skipDuplicates: true,
  });
}

export async function claim(db: PrismaClient, now: Date, limit: number): Promise<Job[]> {
  return db.$queryRaw<Job[]>`
    UPDATE jobs SET status = 'RUNNING', "lockedAt" = ${now}, attempts = attempts + 1, "updatedAt" = ${now}
    WHERE id IN (
      SELECT id FROM jobs WHERE status = 'PENDING' AND "runAt" <= ${now}
      ORDER BY "runAt" ASC LIMIT ${limit}
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *`;
}

/** Jobs left RUNNING by a crashed worker go back in the queue. */
export async function releaseStale(db: PrismaClient, now: Date) {
  const { count } = await db.job.updateMany({
    where: { status: "RUNNING", lockedAt: { lt: new Date(now.getTime() - STALE_MINUTES * 60_000) } },
    data: { status: "PENDING", lockedAt: null },
  });
  return count;
}

export async function runDueJobs(db: PrismaClient, handlers: Record<string, Handler>, opts: { now?: Date; limit?: number } = {}) {
  const now = opts.now ?? new Date();
  const jobs = await claim(db, now, opts.limit ?? 25);
  const summary = { ran: 0, done: 0, skipped: 0, retried: 0, failed: 0 };
  for (const job of jobs) {
    summary.ran++;
    try {
      const handler = handlers[job.type];
      if (!handler) throw new Error(`No handler for job type "${job.type}"`);
      const out = await handler(job, db);
      await db.job.update({ where: { id: job.id }, data: { status: out.status, result: out.result.slice(0, 300), doneAt: new Date(), lockedAt: null, lastError: null } });
      summary[out.status === "DONE" ? "done" : "skipped"]++;
    } catch (e) {
      const error = ((e as Error).message ?? String(e)).slice(0, 500);
      const giveUp = job.attempts >= job.maxAttempts;
      const wait = BACKOFF_MINUTES[Math.min(job.attempts - 1, BACKOFF_MINUTES.length - 1)];
      await db.job.update({
        where: { id: job.id },
        data: giveUp
          ? { status: "FAILED", lastError: error, lockedAt: null, doneAt: new Date() }
          : { status: "PENDING", lastError: error, lockedAt: null, runAt: new Date(now.getTime() + wait * 60_000) },
      });
      console.error(`[jobs] ${job.type} ${job.dedupeKey} attempt ${job.attempts} failed: ${error}`);
      if (giveUp && job.type !== "monitor.error_alert") {
        const { reportError } = await import("@/lib/monitoring/report");
        await reportError(db, { kind: "job", message: `${job.type} gave up after ${job.attempts} tries: ${error}`.slice(0, 500), where: `job ${job.type}` }).catch(() => {});
      }
      summary[giveUp ? "failed" : "retried"]++;
    }
  }
  return summary;
}

export async function retryJob(db: PrismaClient, id: string) {
  return db.job.update({ where: { id }, data: { status: "PENDING", runAt: new Date(), attempts: 0, lastError: null, doneAt: null } });
}

export async function cancelJob(db: PrismaClient, id: string) {
  const { count } = await db.job.updateMany({ where: { id, status: { in: ["PENDING", "FAILED"] } }, data: { status: "CANCELLED", doneAt: new Date() } });
  return count > 0;
}
