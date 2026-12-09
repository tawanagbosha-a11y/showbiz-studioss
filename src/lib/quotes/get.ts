import "server-only";
import { db } from "@/lib/db";

/** Look up a quote by its unguessable public token. */
export async function getQuoteByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  return db.quote.findFirst({
    where: { publicToken: token, deletedAt: null },
    include: {
      items: { orderBy: { createdAt: "asc" } },
      enquiry: { select: { name: true, company: true, email: true, phone: true } },
    },
  });
}

export type PublicQuote = NonNullable<Awaited<ReturnType<typeof getQuoteByToken>>>;

export const isExpired = (q: { validUntil: Date; status: string }, now = new Date()) =>
  q.status === "EXPIRED" || (q.status !== "ACCEPTED" && q.validUntil < now);
