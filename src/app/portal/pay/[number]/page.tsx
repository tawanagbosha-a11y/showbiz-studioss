import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { waLink } from "@/config/business";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { onlineProvider, payableInvoice } from "@/lib/payments/online";
import { loadPaymentSettings, withFee } from "@/lib/payments/settings";
import { requireClient } from "@/lib/portal/auth";
import { getBusiness } from "@/lib/settings/business";
import { PortalFrame } from "../../PortalFrame";
import { CardPayForm, MobilePayForm, ProofForm } from "../../PayForms";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const TYPE = { DEPOSIT: "Deposit", BALANCE: "Final payment", EXTRA: "Extra work" } as const;

async function Pay({ params }: { params: Promise<{ number: string }> }) {
  const { client } = await requireClient();
  const { number } = await params;
  const found = await payableInvoice(db, client.id, decodeURIComponent(number));
  if (!found) notFound();
  const { inv, due } = found;
  const [settings, biz] = await Promise.all([loadPaymentSettings(db), getBusiness()]);
  const provider = onlineProvider();
  const online = !!provider && provider.currencies.includes(inv.currency) && due > 0;
  const fmt = (m: number) => formatMoney(m, inv.currency);
  const mobile = withFee(due, settings, "mobile"), card = withFee(due, settings, "card");
  const pendingProofs = inv.payments.filter((p) => p.provider === "proof" && p.status === "PENDING");

  return (
    <PortalFrame clientId={client.clientId} active="billing">
      <SectionHeader level={1} eyebrow={`Invoice ${inv.number}`} title={due > 0 ? `Pay ${fmt(due)}.` : "Nothing to pay."}
        intro={<>{TYPE[inv.type]}{inv.project ? ` for ${inv.project.title} (${inv.project.code})` : ""} · due {date.format(inv.dueDate)}. <a href={`/portal/invoices/${inv.number}/pdf`} className="text-sky underline">Invoice PDF</a></>} />

      {pendingProofs.length > 0 && (
        <p role="status" className="mb-8 rounded-sm border border-electric bg-royal/30 p-4 text-sm text-mist">
          We&apos;re checking the proof you sent for {pendingProofs.map((p) => fmt(p.amountMinor)).join(" + ")}. You&apos;ll get a receipt once it&apos;s confirmed: no need to pay again.
        </p>
      )}

      {due > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          {online ? (
            <>
              <section aria-labelledby="pay-mobile" className="rounded-sm border border-line bg-midnight p-6">
                <h2 id="pay-mobile" className="heading mb-4 text-h3 text-sky">EcoCash / OneMoney</h2>
                <MobilePayForm invoice={inv.number} phone={client.whatsapp ?? client.phone ?? ""} total={fmt(mobile.totalMinor)} fee={mobile.feeMinor ? fmt(mobile.feeMinor) : null} />
              </section>
              <section aria-labelledby="pay-card" className="rounded-sm border border-line bg-midnight p-6">
                <h2 id="pay-card" className="heading mb-4 text-h3 text-sky">Visa / Mastercard</h2>
                <CardPayForm invoice={inv.number} total={fmt(card.totalMinor)} fee={card.feeMinor ? fmt(card.feeMinor) : null} />
              </section>
            </>
          ) : (
            <p className="rounded-sm border border-line bg-midnight p-6 text-mist lg:col-span-2">
              {provider ? `Online payment takes ${provider.currencies.join("/")} only, so please pay this ${inv.currency} invoice by bank transfer and send your proof below.` : "Online payment is coming soon. For now, pay by bank transfer or EcoCash and send your proof below."}
            </p>
          )}

          <section aria-labelledby="pay-proof" className="rounded-sm border border-line bg-midnight p-6 lg:col-span-2">
            <h2 id="pay-proof" className="heading mb-2 text-h3 text-sky">Paid another way? Send your proof</h2>
            <p className="mb-5 text-sm text-muted">
              {biz.paymentInstructions ? <>How to pay: <span className="whitespace-pre-line text-mist">{biz.paymentInstructions}</span><br /></> : <>For bank details, <a href={waLink(biz, `Hi Showbiz Studios, I'd like to pay invoice ${inv.number}. My client ID is ${client.clientId}.`)} className="text-sky underline">message us on WhatsApp</a>.<br /></>}
              Use <strong className="text-ice">{inv.number}</strong> as the reference. No fee on transfers.
            </p>
            <ProofForm invoice={inv.number} due={(due / 100).toFixed(2)} currency={inv.currency} />
          </section>
        </div>
      )}
      <p className="mt-10 text-sm text-muted"><Link href="/portal/billing" className="text-sky underline">← All invoices</Link> · Deposits are non-refundable.</p>
    </PortalFrame>
  );
}

export default function PayPage({ params }: PageProps<"/portal/pay/[number]">) {
  return <Suspense fallback={<Section tone="navy"><p className="text-muted">Loading…</p></Section>}><Pay params={params} /></Suspense>;
}
