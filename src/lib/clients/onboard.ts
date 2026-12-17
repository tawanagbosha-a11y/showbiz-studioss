import { Prisma, type Client, type PrismaClient } from "@prisma/client";
import { nextClientId } from "@/lib/ids";
import { normalizePhone } from "@/lib/phone";

export type DuplicateMatch = { id: string; clientId: string; name: string; reason: "email" | "phone" };

/** Existing clients sharing this email or phone number (phones compared in +E.164 form). */
export async function findDuplicateClients(
  db: PrismaClient | Prisma.TransactionClient,
  p: { email: string; phone?: string | null; country?: string | null },
): Promise<DuplicateMatch[]> {
  const email = p.email.trim().toLowerCase();
  const phone = normalizePhone(p.phone, p.country);
  const rows = await db.client.findMany({
    where: {
      deletedAt: null,
      OR: [
        { email: { equals: email, mode: "insensitive" } },
        ...(phone ? [{ phone }, { whatsapp: phone }] : []),
      ],
    },
    select: { id: true, clientId: true, name: true, email: true, phone: true, whatsapp: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    clientId: r.clientId,
    name: r.name,
    reason: r.email.toLowerCase() === email ? "email" : "phone",
  }));
}

export type OnboardResult = {
  client: Client;
  created: boolean; // false = matched an existing client
  matchedBy: "email" | "phone" | null;
  otherPossibleDuplicates: DuplicateMatch[]; // for admin to review
};

/**
 * Turns a lead (enquiry) into a client with a unique SBZ-YYYY-0001 ID.
 * Duplicate-safe: an existing client with the same email (or else the same phone) is reused,
 * never duplicated. Safe to call twice or concurrently.
 */
export async function convertEnquiryToClient(
  db: PrismaClient,
  enquiryId: string,
  opts: { actorId?: string; now?: Date } = {},
  attempt = 0,
): Promise<OnboardResult> {
  const now = opts.now ?? new Date();
  const enquiry = await db.enquiry.findUniqueOrThrow({ where: { id: enquiryId } });

  if (enquiry.clientId) {
    const client = await db.client.findUniqueOrThrow({ where: { id: enquiry.clientId } });
    if (enquiry.status !== "CONVERTED") await db.enquiry.update({ where: { id: enquiry.id }, data: { status: "CONVERTED" } });
    return { client, created: false, matchedBy: null, otherPossibleDuplicates: [] };
  }

  const phone = normalizePhone(enquiry.phone, enquiry.country);
  const matches = await findDuplicateClients(db, { email: enquiry.email, phone: enquiry.phone, country: enquiry.country });
  const target = matches.find((m) => m.reason === "email") ?? matches.find((m) => m.reason === "phone");

  if (target) {
    const client = await db.client.findUniqueOrThrow({ where: { id: target.id } });
    await db.$transaction([
      db.enquiry.update({ where: { id: enquiry.id }, data: { clientId: client.id, status: "CONVERTED" } }),
      // Fill blanks only: never overwrite details the client or admin already set
      db.client.update({
        where: { id: client.id },
        data: {
          city: client.city ?? enquiry.city,
          phone: client.phone ?? phone,
          whatsapp: client.whatsapp ?? phone,
          company: client.company ?? enquiry.company,
        },
      }),
      db.activityLog.create({
        data: { actorId: opts.actorId, action: "enquiry.linked_to_client", entityType: "client", entityId: client.id, meta: { enquiryId: enquiry.id, matchedBy: target.reason } },
      }),
    ]);
    return {
      client,
      created: false,
      matchedBy: target.reason,
      otherPossibleDuplicates: matches.filter((m) => m.id !== target.id),
    };
  }

  const countryCurrency = (await db.setting.findUnique({ where: { key: "countryCurrency" } }))?.value as Record<string, string> | undefined;

  try {
    const client = await db.$transaction(async (tx) => {
      // Reuse a client-role login with this email if one exists (e.g. created by an earlier, rolled-back attempt)
      const existingUser = await tx.user.findUnique({ where: { email: enquiry.email } });
      const user = existingUser ?? (await tx.user.create({ data: { email: enquiry.email, name: enquiry.name, role: "CLIENT" } }));
      const userId = user.role === "CLIENT" ? user.id : null; // never attach a client record to an admin login

      const created = await tx.client.create({
        data: {
          clientId: await nextClientId(tx, now),
          userId,
          name: enquiry.name,
          company: enquiry.company,
          industry: enquiry.industry,
          email: enquiry.email,
          phone,
          whatsapp: phone,
          country: enquiry.country,
          city: enquiry.city,
          currency: countryCurrency?.[enquiry.country] ?? "USD",
          socialHandles: enquiry.socialHandles.length ? enquiry.socialHandles : undefined,
          source: enquiry.source,
          consentAt: enquiry.consentAt,
          consentVersion: enquiry.consentVersion,
        },
      });
      await tx.enquiry.update({ where: { id: enquiry.id }, data: { clientId: created.id, status: "CONVERTED" } });
      await tx.activityLog.create({
        data: { actorId: opts.actorId, action: "client.created", entityType: "client", entityId: created.id, meta: { clientId: created.clientId, enquiryId: enquiry.id } },
      });
      return created;
    });
    return { client, created: true, matchedBy: null, otherPossibleDuplicates: [] };
  } catch (e) {
    // Another request created this client a moment ago (unique email): try again, which will match it
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && attempt < 2) {
      return convertEnquiryToClient(db, enquiryId, opts, attempt + 1);
    }
    throw e;
  }
}
