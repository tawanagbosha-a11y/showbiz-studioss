"use server";

import { z } from "zod";
import { uploadProblem } from "@/lib/security/virus-scan";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { BillingError, createInvoice, markInvoiceSent, recordPayment, voidInvoice } from "@/lib/admin/billing";
import { sendInvoiceEmail } from "@/lib/email/invoice-mail";
import { emit } from "@/lib/automation/events";
import { formatMoney } from "@/lib/money";
import { attachProof, checkProofFile, reviewProof } from "@/lib/payments/proof";
import { putObject } from "@/lib/storage";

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
    // A new key per send, so "Send again" really re-sends (a reminder)
    const r = await sendInvoiceEmail(db, inv.id, `invoice:${inv.id}:${Date.now()}`);
    const full = r.invoice;
    await emit(db, { type: "invoice.sent", invoiceId: inv.id, dueDate: inv.dueDate });
    if (r.status === "FAILED") throw new AdminError(`Marked as sent, but the email FAILED (${r.error}). Check email settings, then send again.`);
    return { id: inv.id, message: `${full.number} sent to ${full.client.email}.`, meta: { number: full.number } };
  }));
}

export async function markPaidAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("payment.recorded", "invoice", (admin) => wrap(async () => {
    const d = z.object({
      invoiceId: id,
      method: z.enum(["CASH", "BANK_TRANSFER", "MOBILE_MONEY", "CARD", "OTHER"]),
      amount: z.string().trim().optional().transform((v) => v || null).pipe(money("Amount").nullable()),
      reference: z.string().trim().max(120).optional().transform((v) => v || null),
      receivedAt: date,
    }).parse(Object.fromEntries(f));
    // Optional proof (slip, screenshot), checked before any money is recorded
    const pf = f.get("proof");
    const upload = pf && typeof pf === "object" && "arrayBuffer" in pf && pf.size > 0 ? { name: pf.name, bytes: new Uint8Array(await pf.arrayBuffer()) } : null;
    const proof = upload ? checkProofFile(upload) : null;
    if (proof && "error" in proof) throw new AdminError(proof.error);
    if (proof) { const virus = await uploadProblem(proof.bytes, proof.name); if (virus) throw new AdminError(virus); }
    const r = await recordPayment(db, { invoiceId: d.invoiceId, method: d.method, amountMinor: d.amount ?? undefined, reference: d.reference, receivedAt: d.receivedAt, recordedById: admin.id });
    if (proof && !("error" in proof)) await attachProof(db, r.payment.id, proof, putObject, admin.id);
    const project = r.projectStatus ? ` Project moved to ${r.projectStatus.replace("_", " ").toLowerCase()}.` : "";
    return {
      id: d.invoiceId,
      message: `Recorded ${formatMoney(r.payment.amountMinor, r.payment.currency)} on ${r.invoice.number}${r.fullyPaid ? ": paid in full" : ": part payment"}. Receipt ${r.payment.receiptNumber} emailed.${project}`,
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

export async function reviewProofAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  const decision = f.get("decision") === "approve" ? "approve" : "reject";
  return adminAction(decision === "approve" ? "payment.proof_approved" : "payment.proof_rejected", "payment", (admin) => wrap(async () => {
    const pid = id.parse(f.get("paymentId"));
    const r = await reviewProof(db, admin.id, pid, decision, String(f.get("reason") ?? ""));
    return {
      id: pid,
      message: r ? `Approved. Receipt ${r.receiptNumber} sent to the client.${r.projectStatus ? ` Project moved to ${r.projectStatus.replace("_", " ").toLowerCase()}.` : ""}` : "Rejected. The client has been told why.",
      meta: { decision },
    };
  }));
}
