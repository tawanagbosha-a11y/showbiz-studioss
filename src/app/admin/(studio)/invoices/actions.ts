"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { BillingError, createInvoice, markInvoiceSent, recordPayment, voidInvoice } from "@/lib/admin/billing";
import { siteUrl } from "@/config/seo";
import { sendEmail } from "@/lib/email/send";
import { invoiceEmail } from "@/lib/email/templates";
import { formatMoney } from "@/lib/money";

const id = z.string().min(1);
const money = (label: string) => z.string().trim().regex(/^\d+(\.\d{1,2})?$/, `${label}: a number like 250 or 99.50`).transform((v) => Math.round(Number(v) * 100));
const date = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date").transform((v) => new Date(`${v}T17:00:00Z`));

const wrap = async <T,>(fn: () => Promise<T>) => {
  try { return await fn(); } catch (e) { if (e instanceof BillingError) throw new AdminError(e.message); throw e; }
};

export async function createInvoiceAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("invoice.created", "invoice", () => wrap(async () => {
    const d = z.object({
      clientId: z.string().min(1, "Choose a client"),
      projectId: z.string().optional().transform((v) => v || null),
      type: z.enum(["DEPOSIT", "BALANCE", "EXTRA"]),
      currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Currency: 3 letters, e.g. USD"),
      amount: money("Amount"),
      tax: z.string().trim().optional().transform((v) => v || "0").pipe(money("Tax")),
      dueDate: date,
    }).parse(Object.fromEntries(f));
    const inv = await createInvoice(db, { ...d, amountMinor: d.amount, taxMinor: d.tax });
    return { id: inv.id, message: `Drafted ${inv.number}. Send it when ready.`, meta: { number: inv.number, type: d.type, amount: d.amount + d.tax, currency: d.currency } };
  }));
}

/** Marks SENT and emails the client a link to their billing page (where the PDF is). */
export async function sendInvoiceAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("invoice.sent", "invoice", () => wrap(async () => {
    const inv = await markInvoiceSent(db, id.parse(f.get("invoiceId")));
    const full = await db.invoice.findUniqueOrThrow({ where: { id: inv.id }, include: { client: true, project: { select: { title: true, code: true } } } });
    const mail = await invoiceEmail({
      name: full.client.name, number: full.number, amount: formatMoney(full.amountMinor + full.taxMinor, full.currency),
      project: full.project ? `${full.project.title} (${full.project.code})` : "your project",
      dueDate: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(full.dueDate),
      url: `${siteUrl}/portal/billing`, payment: "",
    });
    // A new key per send, so "Send again" really re-sends (a reminder)
    const r = await sendEmail({ to: full.client.email, ...mail, template: "invoice", idempotencyKey: `invoice:${full.id}:${Date.now()}` });
    if (r.status === "FAILED") throw new AdminError(`Marked as sent, but the email FAILED (${r.error}). Check email settings, then send again.`);
    return { id: inv.id, message: `${full.number} sent to ${full.client.email}.`, meta: { number: full.number } };
  }));
}

export async function markPaidAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("payment.recorded", "invoice", () => wrap(async () => {
    const d = z.object({
      invoiceId: id,
      method: z.enum(["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CARD", "OTHER"]),
      amount: z.string().trim().optional().transform((v) => v || null).pipe(money("Amount").nullable()),
      reference: z.string().trim().max(120).optional().transform((v) => v || null),
      receivedAt: date,
    }).parse(Object.fromEntries(f));
    const r = await recordPayment(db, { invoiceId: d.invoiceId, method: d.method, amountMinor: d.amount ?? undefined, reference: d.reference, receivedAt: d.receivedAt });
    const project = r.projectStatus ? ` Project moved to ${r.projectStatus.replace("_", " ").toLowerCase()}.` : "";
    return {
      id: d.invoiceId,
      message: `Recorded ${formatMoney(r.payment.amountMinor, r.payment.currency)} on ${r.invoice.number}${r.fullyPaid ? ": paid in full" : ": part payment"}.${project}`,
      meta: { number: r.invoice.number, amount: r.payment.amountMinor, currency: r.payment.currency, method: d.method, reference: d.reference },
    };
  }));
}

export async function voidInvoiceAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("invoice.voided", "invoice", () => wrap(async () => {
    const inv = await voidInvoice(db, id.parse(f.get("invoiceId")));
    return { id: inv.id, message: `${inv.number} voided.`, meta: { number: inv.number } };
  }));
}
