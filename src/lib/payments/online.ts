import type { Payment, PrismaClient } from "@prisma/client";
import { siteUrl } from "@/config/seo";
import { confirmPayment } from "@/lib/admin/billing";
import { normalizePhone } from "@/lib/phone";
import { invoiceTotals } from "@/lib/portal/billing";
import { createPaynow, paynowConfigFromEnv } from "./paynow";
import { ProviderError, type PaymentProvider, type ProviderResult } from "./provider";
import { loadPaymentSettings, withFee, type OnlineKind } from "./settings";

/** The configured provider, or null when online payments aren't set up (the portal then shows bank details + proof upload). */
export function onlineProvider(): PaymentProvider | null {
  const cfg = paynowConfigFromEnv();
  return cfg ? createPaynow(cfg) : null;
}

export class PayError extends Error {}
const MAX_ATTEMPTS_PER_HOUR = 6;
const PENDING_GIVE_UP_MS = 24 * 3600_000;

export async function payableInvoice(db: PrismaClient, clientId: string, number: string) {
  const inv = await db.invoice.findFirst({
    where: { number, clientId, deletedAt: null, status: { in: ["SENT", "OVERDUE"] } },
    include: { payments: { where: { deletedAt: null } }, client: true, project: { select: { title: true, code: true } } },
  });
  if (!inv) return null;
  return { inv, due: invoiceTotals(inv).due };
}

/** Starts an online payment for the full amount due. Returns where to send the browser next. */
export async function startOnlinePayment(
  db: PrismaClient,
  a: { clientId: string; invoiceNumber: string; kind: OnlineKind; phone?: string; mobileMethod?: "ecocash" | "onemoney" },
  provider: PaymentProvider | null = onlineProvider(),
): Promise<{ payment: Payment; redirectUrl?: string; instructions?: string }> {
  if (!provider) throw new PayError("Online payments aren't switched on yet. Please pay by bank transfer and upload your proof below.");
  const found = await payableInvoice(db, a.clientId, a.invoiceNumber);
  if (!found || found.due <= 0) throw new PayError("This invoice has nothing to pay.");
  const { inv, due } = found;
  if (!provider.currencies.includes(inv.currency)) throw new PayError(`Online payment takes ${provider.currencies.join("/")} only. Please pay this ${inv.currency} invoice by bank transfer.`);

  const recent = await db.payment.count({ where: { invoiceId: inv.id, provider: provider.name, createdAt: { gte: new Date(Date.now() - 3600_000) } } });
  if (recent >= MAX_ATTEMPTS_PER_HOUR) throw new PayError("Too many payment attempts. Please wait a little or WhatsApp us.");

  let phone: string | null = null;
  if (a.kind === "mobile") {
    phone = normalizePhone(a.phone ?? "", "ZW");
    if (!phone || !/^\+2637\d{8}$/.test(phone)) throw new PayError("Enter a Zimbabwe mobile number, e.g. 077 123 4567.");
  }

  const settings = await loadPaymentSettings(db);
  const { totalMinor, feeMinor } = withFee(due, settings, a.kind);
  const payment = await db.payment.create({
    data: {
      invoiceId: inv.id, provider: provider.name, method: a.kind === "card" ? "CARD" : "MOBILE_MONEY", status: "PENDING",
      currency: inv.currency, amountMinor: due, feeMinor, payerPhone: phone,
    },
  });
  const input = {
    reference: `${inv.number}/${payment.id}`,
    amountMinor: totalMinor,
    currency: inv.currency,
    description: `Showbiz Studios ${inv.number}${inv.project ? ` · ${inv.project.code}` : ""}`,
    email: inv.client.email,
    returnUrl: `${siteUrl}/portal/pay/status/${payment.id}`,
    resultUrl: `${siteUrl}/api/payments/${provider.name}/result`,
  };
  try {
    if (a.kind === "card") {
      const r = await provider.startCheckout(input);
      await db.payment.update({ where: { id: payment.id }, data: { pollUrl: r.pollUrl } });
      return { payment, redirectUrl: r.redirectUrl };
    }
    const local = "0" + phone!.slice(4); // Paynow wants 07XXXXXXXX
    const r = await provider.startMobile({ ...input, phone: local, method: a.mobileMethod ?? "ecocash" });
    await db.payment.update({ where: { id: payment.id }, data: { pollUrl: r.pollUrl } });
    return { payment, instructions: r.instructions };
  } catch (e) {
    const msg = e instanceof ProviderError ? e.message : "The payment service didn't answer.";
    await db.payment.update({ where: { id: payment.id }, data: { status: "FAILED", note: msg.slice(0, 300) } });
    console.error("[payments] start failed", e);
    throw new PayError(`We couldn't start the payment (${msg}). Please try again, or pay by bank transfer.`);
  }
}

/**
 * Apply what the provider says about a payment. Safe to call any number of times, from the
 * webhook, the status page or the worker: only the first "paid" counts.
 */
export async function applyProviderResult(db: PrismaClient, payment: Payment, r: ProviderResult) {
  if (payment.status !== "PENDING") return payment.status;
  if (r.status === "paid") {
    const expected = payment.amountMinor + payment.feeMinor;
    if (Math.abs(r.amountMinor - expected) > 1) {
      // Never credit an amount we didn't ask for; the studio checks it by hand
      await db.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { status: "FAILED", note: `Amount mismatch: provider reported ${r.amountMinor}, expected ${expected}. Check in Paynow.` } });
      console.error(`[payments] amount mismatch on ${payment.id}`);
      return "FAILED";
    }
    await confirmPayment(db, payment.id, { providerRef: r.providerRef });
    return "SUCCEEDED";
  }
  if (r.status === "failed") {
    await db.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { status: "FAILED", note: `Paynow: ${r.rawStatus}` } });
    return "FAILED";
  }
  if (Date.now() - payment.createdAt.getTime() > PENDING_GIVE_UP_MS) {
    await db.payment.updateMany({ where: { id: payment.id, status: "PENDING" }, data: { status: "FAILED", note: "Not completed within 24 hours" } });
    return "FAILED";
  }
  return "PENDING";
}

/** Ask the provider for a pending online payment's status (status page + worker). */
export async function refreshPayment(db: PrismaClient, paymentId: string, provider: PaymentProvider | null = onlineProvider()) {
  const p = await db.payment.findUnique({ where: { id: paymentId } });
  if (!p) return null;
  if (p.status !== "PENDING" || !p.pollUrl || !provider || p.provider !== provider.name) return p.status;
  try {
    return await applyProviderResult(db, p, await provider.check(p.pollUrl));
  } catch (e) {
    console.error("[payments] status check failed", (e as Error).message);
    return "PENDING";
  }
}

/** Webhook: verify the signature, then re-check with the provider using the poll URL WE stored (never the one in the body). */
export async function handleWebhook(db: PrismaClient, body: string, provider: PaymentProvider | null = onlineProvider()) {
  if (!provider) return { ok: false as const, status: 404 };
  const r = provider.parseWebhook(body);
  if (!r) return { ok: false as const, status: 400 };
  const id = r.reference.split("/").pop() ?? "";
  const p = await db.payment.findUnique({ where: { id } });
  if (!p || p.provider !== provider.name) return { ok: true as const, status: 200, result: "unknown reference" };
  const status = await refreshPayment(db, p.id, provider);
  return { ok: true as const, status: 200, result: status };
}

/** Worker sweep: settle online payments whose webhook never arrived. */
export async function refreshPendingPayments(db: PrismaClient, provider: PaymentProvider | null = onlineProvider()) {
  if (!provider) return 0;
  const pending = await db.payment.findMany({
    where: { status: "PENDING", provider: provider.name, pollUrl: { not: null }, createdAt: { lt: new Date(Date.now() - 60_000) } },
    orderBy: { createdAt: "asc" }, take: 20,
  });
  for (const p of pending) await refreshPayment(db, p.id, provider);
  return pending.length;
}
