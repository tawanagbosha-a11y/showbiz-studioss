"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { kickJobs } from "@/lib/automation/kick";
import { db } from "@/lib/db";
import { PayError, refreshPayment, startOnlinePayment } from "@/lib/payments/online";
import { submitProof } from "@/lib/payments/proof";
import { requireClient } from "@/lib/portal/auth";
import { limited } from "@/lib/security/guard";
import { putObject } from "@/lib/storage";
import type { ActionState } from "./project";

/** EcoCash/OneMoney (phone prompt) or card (Paynow's own page: we never see card details). */
export async function startPaymentAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { client } = await requireClient();
  const busy = await limited("payment");
  if (busy) return { status: "error", message: busy };
  const kind = form.get("kind") === "card" ? "card" : "mobile";
  let next: string;
  try {
    const r = await startOnlinePayment(db, {
      clientId: client.id,
      invoiceNumber: String(form.get("invoice") ?? ""),
      kind,
      phone: String(form.get("phone") ?? ""),
      mobileMethod: form.get("method") === "onemoney" ? "onemoney" : "ecocash",
    });
    next = r.redirectUrl ?? `/portal/pay/status/${r.payment.id}`;
  } catch (e) {
    if (e instanceof PayError) return { status: "error", message: e.message };
    console.error("[pay] start failed", e);
    return { status: "error", message: "Something went wrong starting the payment. Please try again." };
  }
  redirect(next);
}

export type PayStatus = { status: "PENDING" | "SUCCEEDED" | "FAILED" | "REFUNDED" | "NOT_FOUND"; receipt?: string | null; note?: string | null };

/** The status page asks every few seconds; we ask Paynow (only for this client's own payment). */
export async function checkPaymentAction(paymentId: string): Promise<PayStatus> {
  const { client } = await requireClient();
  const p = await db.payment.findFirst({ where: { id: paymentId, invoice: { clientId: client.id } } });
  if (!p) return { status: "NOT_FOUND" };
  if (p.status === "PENDING") {
    await refreshPayment(db, p.id);
    kickJobs(); // receipt email right away if it just went through
  }
  const now = await db.payment.findUniqueOrThrow({ where: { id: p.id } });
  return { status: now.status, receipt: now.receiptNumber, note: now.note };
}

export async function submitProofAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { who } = await requireClient();
  const busy = await limited("proof");
  if (busy) return { status: "error", message: busy };
  const f = form.get("proof");
  const upload = f && typeof f === "object" && "arrayBuffer" in f ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) } : null;
  const r = await submitProof(db, who, {
    invoiceNumber: form.get("invoice"), method: form.get("method"), amount: form.get("amount"), reference: form.get("reference") ?? "",
  }, upload, putObject);
  if (!r.ok) return { status: "error", message: r.error };
  kickJobs();
  refresh();
  return { status: "ok", message: "Thank you! We'll check it and send your receipt within one working day." };
}
