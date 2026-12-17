import { emit } from "@/lib/automation/events";
import type { InvoiceType, PaymentMethod, PrismaClient } from "@prisma/client";
import { nextSequenceId } from "@/lib/ids";
import { finalsUnlocked, invoiceTotals } from "@/lib/portal/billing";

export class BillingError extends Error {}
const live = { deletedAt: null } as const;
const DAY = 86_400_000;

export async function createInvoice(
  db: PrismaClient,
  p: { clientId: string; projectId?: string | null; type: InvoiceType; currency: string; amountMinor: number; taxMinor?: number; dueDate: Date },
) {
  if (p.amountMinor <= 0) throw new BillingError("Amount must be more than zero.");
  if (p.projectId) {
    const project = await db.project.findFirst({ where: { id: p.projectId, clientId: p.clientId, ...live } });
    if (!project) throw new BillingError("That project doesn't belong to this client.");
  }
  return db.$transaction(async (tx) => {
    const number = await nextSequenceId(tx, "invoice");
    return tx.invoice.create({
      data: { number, clientId: p.clientId, projectId: p.projectId || null, type: p.type, currency: p.currency, amountMinor: p.amountMinor, taxMinor: p.taxMinor ?? 0, dueDate: p.dueDate },
    });
  });
}

/** What's still to bill on a project's quote: total minus every deposit/balance invoice not voided. */
export async function unbilledOnQuote(db: PrismaClient, projectId: string) {
  const project = await db.project.findUniqueOrThrow({
    where: { id: projectId },
    include: { quote: true, invoices: { where: { ...live, status: { not: "VOID" }, type: { in: ["DEPOSIT", "BALANCE"] } } } },
  });
  if (!project.quote) return null;
  const billed = project.invoices.filter((i) => i.currency === project.quote!.currency).reduce((s, i) => s + i.amountMinor + i.taxMinor, 0);
  return { currency: project.quote.currency, minor: Math.max(0, project.quote.totalMinor - billed), clientId: project.clientId };
}

export async function draftBalanceInvoice(db: PrismaClient, projectId: string, now = new Date()) {
  const left = await unbilledOnQuote(db, projectId);
  if (!left) throw new BillingError("This project has no quote: create the invoice by hand on the Invoices page.");
  if (left.minor <= 0) throw new BillingError("Nothing left to bill on this quote.");
  return createInvoice(db, { clientId: left.clientId, projectId, type: "BALANCE", currency: left.currency, amountMinor: left.minor, dueDate: new Date(now.getTime() + 7 * DAY) });
}

/** DRAFT → SENT (returns the invoice so the caller can email it). */
export async function markInvoiceSent(db: PrismaClient, id: string, now = new Date()) {
  const inv = await db.invoice.findFirst({ where: { id, ...live } });
  if (!inv) throw new BillingError("Invoice not found.");
  if (inv.status === "VOID" || inv.status === "PAID") throw new BillingError(`This invoice is ${inv.status.toLowerCase()}.`);
  return db.invoice.update({ where: { id }, data: { status: inv.status === "DRAFT" ? "SENT" : inv.status, sentAt: inv.sentAt ?? now } });
}

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
export type Settled = { paymentId: string; invoiceId: string; projectId: string | null; fullyPaid: boolean; projectStatus: string | null; receiptNumber: string | null };

/**
 * After a payment is SUCCEEDED (inside the same transaction): marks the invoice PAID once covered,
 * then moves the project along: deposit cleared → DEPOSIT_PAID; everything billed (incl. a balance
 * invoice) cleared on a delivered project → PAID (final files unlock).
 */
export async function applyPaymentToInvoice(tx: Tx, invoiceId: string, now: Date) {
  const inv = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { payments: { where: live } } });
  const { due } = invoiceTotals({ ...inv, status: inv.status === "PAID" ? "SENT" : inv.status });
  const fullyPaid = due <= 0;
  if (inv.status !== "PAID" && inv.status !== "VOID") {
    await tx.invoice.update({
      where: { id: inv.id },
      data: fullyPaid ? { status: "PAID", paidAt: now, sentAt: inv.sentAt ?? now } : { status: inv.status === "DRAFT" ? "SENT" : inv.status, sentAt: inv.sentAt ?? now },
    });
  }
  let projectStatus: string | null = null;
  if (inv.projectId) {
    const project = await tx.project.findUniqueOrThrow({
      where: { id: inv.projectId },
      include: { invoices: { where: live, select: { id: true, type: true, status: true, amountMinor: true, taxMinor: true, currency: true, payments: { where: live, select: { status: true, amountMinor: true } } } } },
    });
    if (fullyPaid && inv.type === "DEPOSIT" && project.status === "AWAITING_DEPOSIT") projectStatus = "DEPOSIT_PAID";
    else if (project.status === "DELIVERED" && finalsUnlocked(project.status, project.invoices)) projectStatus = "PAID";
    if (projectStatus) await tx.project.update({ where: { id: project.id }, data: { status: projectStatus as "DEPOSIT_PAID" | "PAID" } });
  }
  return { fullyPaid, projectStatus, projectId: inv.projectId };
}

/** Receipt email, deposit → brief request, studio note: queued once each. */
export async function afterPayment(db: PrismaClient, r: Settled) {
  await emit(db, { type: "payment.received", paymentId: r.paymentId });
  if (r.projectStatus === "DEPOSIT_PAID" && r.projectId) await emit(db, { type: "deposit.paid", projectId: r.projectId, invoiceId: r.invoiceId });
}

/**
 * Turns a PENDING payment (online, or a client's proof of payment) into SUCCEEDED, exactly once:
 * a second webhook, poll or double click finds it already done and changes nothing.
 */
export async function confirmPayment(
  db: PrismaClient, paymentId: string,
  o: { providerRef?: string | null; verifiedById?: string; receivedAt?: Date; amountMinor?: number } = {},
): Promise<Settled | null> {
  const now = new Date();
  const r = await db.$transaction(async (tx) => {
    const { count } = await tx.payment.updateMany({
      where: { id: paymentId, status: "PENDING", deletedAt: null },
      data: {
        status: "SUCCEEDED", receivedAt: o.receivedAt ?? now, providerRef: o.providerRef ?? undefined,
        verifiedById: o.verifiedById, verifiedAt: o.verifiedById ? now : undefined,
        ...(o.amountMinor ? { amountMinor: o.amountMinor } : {}),
      },
    });
    if (count !== 1) return null;
    const receiptNumber = await nextSequenceId(tx, "receipt", now);
    const pay = await tx.payment.update({ where: { id: paymentId }, data: { receiptNumber } });
    const a = await applyPaymentToInvoice(tx, pay.invoiceId, now);
    return { paymentId, invoiceId: pay.invoiceId, receiptNumber, ...a };
  });
  if (r) await afterPayment(db, r);
  return r;
}

/** Records money received by hand (cash, bank transfer, EcoCash send-money...), optionally with proof attached. */
export async function recordPayment(
  db: PrismaClient,
  p: { invoiceId: string; method: PaymentMethod; amountMinor?: number; reference?: string | null; receivedAt?: Date; recordedById?: string },
) {
  const now = p.receivedAt ?? new Date();
  const r = await db.$transaction(async (tx) => {
    const inv = await tx.invoice.findFirst({ where: { id: p.invoiceId, ...live }, include: { payments: { where: live } } });
    if (!inv) throw new BillingError("Invoice not found.");
    if (inv.status === "VOID") throw new BillingError("This invoice was voided.");
    const { due } = invoiceTotals(inv);
    if (due <= 0) throw new BillingError("This invoice is already paid.");
    const amount = p.amountMinor ?? due;
    if (amount <= 0) throw new BillingError("Amount must be more than zero.");
    if (amount > due) throw new BillingError("That's more than what's due on this invoice.");

    const receiptNumber = await nextSequenceId(tx, "receipt", now);
    const payment = await tx.payment.create({
      data: {
        invoiceId: inv.id, provider: "manual", reference: p.reference || null, method: p.method, status: "SUCCEEDED",
        currency: inv.currency, amountMinor: amount, receivedAt: now, receiptNumber,
        verifiedById: p.recordedById, verifiedAt: p.recordedById ? new Date() : null,
      },
    });
    const a = await applyPaymentToInvoice(tx, inv.id, now);
    return { payment, invoice: inv, ...a, settled: { paymentId: payment.id, invoiceId: inv.id, receiptNumber, ...a } satisfies Settled };
  });
  await afterPayment(db, r.settled);
  return r;
}

export async function voidInvoice(db: PrismaClient, id: string) {
  const inv = await db.invoice.findFirst({ where: { id, ...live }, include: { payments: { where: { ...live, status: "SUCCEEDED" } } } });
  if (!inv) throw new BillingError("Invoice not found.");
  if (inv.payments.length) throw new BillingError("Money was received on this invoice, so it can't be voided. Record a refund instead.");
  return db.invoice.update({ where: { id }, data: { status: "VOID" } });
}

/** Unpaid, sent, and past its due date. */
export const isOverdue = (inv: { status: string; dueDate: Date }, now = new Date()) =>
  (inv.status === "SENT" || inv.status === "OVERDUE") && inv.dueDate.getTime() < now.getTime();
