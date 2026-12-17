import type { PrismaClient } from "@prisma/client";

/** Remove queued jobs and WhatsApp drafts that mention any of these ids (test clean-up). */
export async function deleteJobsFor(db: PrismaClient, ids: string[]) {
  const keys = ids.filter(Boolean);
  if (!keys.length) return;
  const like = keys.map((id) => ({ dedupeKey: { contains: id } }));
  await db.job.deleteMany({ where: { OR: like } });
  await db.whatsAppMessage.deleteMany({ where: { OR: like } });
  await db.emailOutbox.deleteMany({ where: { OR: keys.map((id) => ({ idempotencyKey: { contains: id } })) } });
}
