import { randomBytes } from "node:crypto";
import type { PaymentMethod, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { BillingError, confirmPayment } from "@/lib/admin/billing";
import { emit } from "@/lib/automation/events";
import { invoiceTotals } from "@/lib/portal/billing";
import { uploadProblem } from "@/lib/security/virus-scan";
import { MAX_UPLOAD_BYTES, safeFilename, sniff } from "@/lib/storage/filetypes";

/**
 * Proof of payment: the client paid by bank transfer / EcoCash send-money and uploads the slip
 * or screenshot. It waits as a PENDING payment until the studio approves it (then it counts and a
 * receipt goes out) or rejects it (the client is told why).
 */
export type Upload = { name: string; bytes: Uint8Array };
type Put = (key: string, data: Uint8Array) => Promise<void>;
const PROOF_TYPES = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
const MAX_PENDING_PROOFS = 3;

export const proofSchema = z.object({
  invoiceNumber: z.string().trim().min(3).max(40),
  method: z.enum(["BANK_TRANSFER", "MOBILE_MONEY", "CASH", "OTHER"]),
  amount: z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the amount you paid, like 250 or 99.50").transform((v) => Math.round(Number(v) * 100)),
  reference: z.string().trim().max(120).optional().transform((v) => v || null),
});

/** Checks the file is a real image or PDF under 20 MB. Returns an error message or the checked file. */
export function checkProofFile(u: Upload | null): { error: string } | { name: string; bytes: Uint8Array; mime: string } {
  if (!u || u.bytes.length === 0) return { error: "Attach a screenshot or PDF of the payment." };
  if (u.bytes.length > MAX_UPLOAD_BYTES) return { error: "That file is over 20 MB." };
  const kind = sniff(u.bytes, u.name);
  if (!kind || !PROOF_TYPES.includes(kind.mime)) return { error: "Proof must be a photo/screenshot (JPG, PNG, WebP) or a PDF." };
  return { name: safeFilename(u.name), bytes: u.bytes, mime: kind.mime };
}

export async function attachProof(db: PrismaClient, paymentId: string, file: { name: string; bytes: Uint8Array; mime: string }, put: Put, uploadedById?: string) {
  const key = `payments/${paymentId}/proof-${Date.now()}-${randomBytes(6).toString("hex")}-${file.name}`;
  await put(key, file.bytes);
  return db.file.create({ data: { paymentId, kind: "PROOF_OF_PAYMENT", storageKey: key, filename: file.name, mimeType: file.mime, sizeBytes: file.bytes.length, uploadedById } });
}

export async function submitProof(
  db: PrismaClient, who: { clientId: string; userId: string }, raw: Record<string, unknown>, upload: Upload | null, put: Put,
): Promise<{ ok: true; paymentId: string } | { ok: false; error: string }> {
  const parsed = proofSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const d = parsed.data;
  const inv = await db.invoice.findFirst({
    where: { number: d.invoiceNumber, clientId: who.clientId, deletedAt: null, status: { in: ["SENT", "OVERDUE"] } },
    include: { payments: { where: { deletedAt: null } } },
  });
  if (!inv) return { ok: false, error: "We couldn't find that invoice on your account." };
  const { due } = invoiceTotals(inv);
  if (due <= 0) return { ok: false, error: "This invoice is already paid." };
  if (d.amount <= 0 || d.amount > due) return { ok: false, error: `The amount should be between 0.01 and what's due.` };
  if (inv.payments.filter((p) => p.status === "PENDING" && p.provider === "proof").length >= MAX_PENDING_PROOFS) {
    return { ok: false, error: "We're still checking your earlier proofs. We'll confirm within one working day." };
  }
  const file = checkProofFile(upload);
  if (!("error" in file)) {
    const virus = await uploadProblem(file.bytes, file.name);
    if (virus) return { ok: false, error: virus };
  }
  if ("error" in file) return { ok: false, error: file.error };

  const payment = await db.payment.create({
    data: { invoiceId: inv.id, provider: "proof", method: d.method as PaymentMethod, status: "PENDING", currency: inv.currency, amountMinor: d.amount, reference: d.reference },
  });
  await attachProof(db, payment.id, file, put, who.userId);
  await db.activityLog.create({ data: { actorId: who.userId, action: "payment.proof_submitted", entityType: "payment", entityId: payment.id, meta: { invoice: inv.number, amount: d.amount } } });
  await emit(db, { type: "payment.proof_submitted", paymentId: payment.id });
  return { ok: true, paymentId: payment.id };
}

/** Studio decision on a proof. Approve → counts as paid + receipt. Reject → client is told why. */
export async function reviewProof(db: PrismaClient, adminId: string, paymentId: string, decision: "approve" | "reject", reason?: string) {
  const p = await db.payment.findUnique({ where: { id: paymentId }, include: { invoice: { include: { payments: { where: { deletedAt: null } } } } } });
  if (!p || p.provider !== "proof") throw new BillingError("Proof not found.");
  if (p.status !== "PENDING") throw new BillingError("This proof was already checked.");
  if (decision === "approve") {
    const others = { ...p.invoice, payments: p.invoice.payments.filter((x) => x.id !== p.id) };
    if (p.amountMinor > invoiceTotals(others).due) throw new BillingError("That's more than what's still due. Reject it, or record the right amount by hand.");
    const r = await confirmPayment(db, p.id, { verifiedById: adminId });
    if (!r) throw new BillingError("This proof was already checked.");
    return r;
  }
  const why = (reason ?? "").trim();
  if (why.length < 5) throw new BillingError("Tell the client why (at least a few words).");
  const { count } = await db.payment.updateMany({ where: { id: p.id, status: "PENDING" }, data: { status: "FAILED", note: why.slice(0, 300), verifiedById: adminId, verifiedAt: new Date() } });
  if (!count) throw new BillingError("This proof was already checked.");
  await emit(db, { type: "payment.proof_rejected", paymentId: p.id });
  return null;
}
