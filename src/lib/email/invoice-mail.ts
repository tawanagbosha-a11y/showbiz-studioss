import "server-only";
import type { PrismaClient } from "@prisma/client";
import { siteUrl } from "@/config/seo";
import { formatMoney } from "@/lib/money";
import { invoiceTotals } from "@/lib/portal/billing";
import { sendEmail } from "./send";
import { invoiceEmail } from "./templates";

export const longDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Harare" });

/**
 * Emails an invoice with a link to the client's billing page (PDF + how to pay).
 * Stage 9 adds an online "Pay now" link on that page.
 */
export async function sendInvoiceEmail(db: PrismaClient, invoiceId: string, idempotencyKey: string) {
  const inv = await db.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { client: true, project: { select: { title: true, code: true } }, payments: { where: { deletedAt: null } } } });
  const { due, total } = invoiceTotals(inv);
  const mail = await invoiceEmail({
    name: inv.client.name, number: inv.number, amount: formatMoney(due > 0 && due < total ? due : total, inv.currency),
    project: inv.project ? `${inv.project.title} (${inv.project.code})` : "your project",
    dueDate: longDate.format(inv.dueDate), url: `${siteUrl}/portal/pay/${inv.number}`, payment: "",
  });
  const r = await sendEmail({ to: inv.client.email, ...mail, template: "invoice", idempotencyKey });
  return { ...r, invoice: inv };
}
