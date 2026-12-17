import type { Invoice, InvoiceStatus, Payment } from "@prisma/client";

type InvoiceWithPayments = Pick<Invoice, "id" | "type" | "status" | "amountMinor" | "taxMinor" | "currency"> & {
  payments: Pick<Payment, "status" | "amountMinor">[];
};

const BILLED: InvoiceStatus[] = ["SENT", "PAID", "OVERDUE"]; // drafts and voided invoices don't count

export function invoiceTotals(inv: InvoiceWithPayments) {
  const total = inv.amountMinor + inv.taxMinor;
  const paid = inv.payments.filter((p) => p.status === "SUCCEEDED").reduce((s, p) => s + p.amountMinor, 0);
  const isPaid = inv.status === "PAID" || paid >= total;
  return { total, paid: Math.min(paid, total), due: isPaid ? 0 : Math.max(0, total - paid), isPaid };
}

/** Balance due per currency (a client could have invoices in more than one). */
export function balanceDue(invoices: InvoiceWithPayments[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const inv of invoices) {
    if (!BILLED.includes(inv.status)) continue;
    const { due } = invoiceTotals(inv);
    if (due > 0) out[inv.currency] = (out[inv.currency] ?? 0) + due;
  }
  return out;
}

/**
 * Final files unlock only once the final (balance) payment has cleared:
 * a BALANCE invoice exists and every billed invoice on the project is fully paid.
 * The studio can also mark the whole project PAID (e.g. cash received in person).
 */
export function finalsUnlocked(projectStatus: string, invoices: InvoiceWithPayments[]): boolean {
  if (projectStatus === "PAID") return true;
  const billed = invoices.filter((i) => BILLED.includes(i.status));
  return billed.some((i) => i.type === "BALANCE") && billed.every((i) => invoiceTotals(i).isPaid);
}
