import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { refreshPayment } from "@/lib/payments/online";
import { requireClient } from "@/lib/portal/auth";
import { PortalFrame } from "../../../PortalFrame";
import { PayStatusWatcher } from "../../../PayForms";

/** Where Paynow sends the browser back, and where we wait for a mobile-money PIN. */
async function Status({ params }: { params: Promise<{ id: string }> }) {
  const { client } = await requireClient();
  const { id } = await params;
  const found = await db.payment.findFirst({ where: { id, invoice: { clientId: client.id } }, include: { invoice: { select: { number: true } } } });
  if (!found) notFound();
  if (found.status === "PENDING") await refreshPayment(db, found.id);
  const p = await db.payment.findUniqueOrThrow({ where: { id } });
  const instructions = p.method === "MOBILE_MONEY"
    ? `Check your phone (${p.payerPhone?.replace(/^\+263/, "0") ?? ""}) and enter your PIN to approve ${formatMoney(p.amountMinor + p.feeMinor, p.currency)}.`
    : "Confirming your card payment with Paynow…";
  return (
    <PortalFrame clientId={client.clientId} active="billing">
      <SectionHeader level={1} eyebrow={`Invoice ${found.invoice.number}`} title="Payment." />
      <PayStatusWatcher paymentId={p.id} instructions={instructions} initial={{ status: p.status, receipt: p.receiptNumber, note: p.note }} />
    </PortalFrame>
  );
}

export default function PayStatusPage({ params }: PageProps<"/portal/pay/status/[id]">) {
  return <Suspense fallback={<Section tone="navy"><p className="text-muted">Loading…</p></Section>}><Status params={params} /></Suspense>;
}
