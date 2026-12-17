import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { waLink } from "@/config/business";
import { getBusiness } from "@/lib/settings/business";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { requireClient } from "@/lib/portal/auth";
import { invoiceTotals } from "@/lib/portal/billing";
import { getBilling } from "@/lib/portal/data";
import { PortalFrame } from "../PortalFrame";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const TYPE = { DEPOSIT: "Deposit", BALANCE: "Balance", EXTRA: "Extra" } as const;
const STATUS = { SUCCEEDED: "Received", PENDING: "Checking", FAILED: "Not accepted", REFUNDED: "Refunded" } as const;
const QUOTE_STATUS = { DRAFT: "Draft", SENT: "Open", ACCEPTED: "Accepted", DECLINED: "Declined", EXPIRED: "Expired" } as const;

async function Billing() {
  const { client } = await requireClient();
  const [b, biz] = await Promise.all([getBilling(db, client.id), getBusiness()]);
  const whatsappLink = (m?: string) => waLink(biz, m);
  const balance = Object.entries(b.balance);
  // Abandoned online attempts are noise; a rejected proof is shown with the reason
  const payments = b.payments.filter((p) => p.status !== "FAILED" || p.provider === "proof");
  return (
    <PortalFrame clientId={client.clientId} active="billing">
      <SectionHeader level={1} eyebrow="Client portal" title="Quotes & invoices."
        intro={balance.length ? <>Balance due: <strong className="text-ice">{balance.map(([c, v]) => formatMoney(v, c)).join(" + ")}</strong></> : "You're all paid up. Thank you!"} />

      {balance.length > 0 && (
        <div className="mb-12 rounded-sm border border-electric bg-royal/30 p-5 text-sm text-mist">
          <strong className="text-ice">How to pay:</strong> tap <strong className="text-ice">Pay</strong> next to an invoice: EcoCash, OneMoney or card, or send proof of a bank transfer.
          Questions? <a href={whatsappLink(`Hi Showbiz Studios, a question about paying. My client ID is ${client.clientId}.`)} className="text-sky underline">WhatsApp us</a>.
        </div>
      )}

      <h2 className="heading mb-5 text-h2 text-sky">Invoices</h2>
      {b.invoices.length === 0 ? <p className="mb-12 text-muted">No invoices yet. Your deposit invoice appears here after you accept a quote.</p> : (
        <div className="relative mb-12 overflow-x-auto rounded-sm border border-line">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-midnight text-xs uppercase tracking-wider text-muted">
              <tr><th className="p-3">Invoice</th><th className="p-3">For</th><th className="p-3">Status</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Due</th><th className="p-3"><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {b.invoices.map((i) => {
                const t = invoiceTotals(i);
                const overdue = !t.isPaid && i.dueDate < new Date();
                return (
                  <tr key={i.id} className="border-t border-line">
                    <td className="p-3 font-mono text-ice">{i.number}<div className="font-sans text-xs text-muted">{date.format(i.createdAt)}</div></td>
                    <td className="p-3 text-mist">{TYPE[i.type]}{i.project && <div className="text-xs text-muted"><Link href={`/portal/projects/${i.project.code}`} className="underline">{i.project.code}</Link></div>}</td>
                    <td className="p-3">{t.isPaid ? <Badge tone="ice">Paid</Badge> : overdue ? <Badge tone="placeholder">Overdue</Badge> : <Badge tone="sky">Due {date.format(i.dueDate)}</Badge>}</td>
                    <td className="p-3 text-right text-mist">{formatMoney(t.total, i.currency)}</td>
                    <td className="p-3 text-right font-semibold text-ice">{formatMoney(t.due, i.currency)}</td>
                    <td className="p-3 text-right">
                      <span className="inline-flex items-center gap-3">
                        {t.due > 0 && i.status !== "PAID" && <Link href={`/portal/pay/${i.number}`} className="rounded-xs bg-electric px-3 py-1.5 font-bold text-midnight">Pay</Link>}
                        <a href={`/portal/invoices/${i.number}/pdf`} className="font-semibold text-sky underline">PDF</a>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="heading mb-5 text-h2 text-sky">Payment history</h2>
      {payments.length === 0 ? <p className="mb-12 text-muted">No payments yet.</p> : (
        <ul className="mb-12 flex flex-col gap-2">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-midnight p-4 text-sm">
              <span className="text-mist">
                {date.format(p.receivedAt ?? p.createdAt)} · {p.method.replace(/_/g, " ").toLowerCase()} · <span className="font-mono">{p.invoiceNumber}</span>
                {p.status === "FAILED" && p.note && <span className="block text-xs text-muted">Not accepted: {p.note}</span>}
              </span>
              <span className="flex flex-wrap items-center gap-3">
                <Badge tone={p.status === "SUCCEEDED" ? "ice" : p.status === "FAILED" ? "placeholder" : "sky"}>{STATUS[p.status]}</Badge>
                <strong className="text-ice">{formatMoney(p.amountMinor, p.currency)}</strong>
                {p.receiptNumber && <a href={`/portal/receipts/${p.receiptNumber}/pdf`} className="text-sky underline">Receipt</a>}
              </span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="heading mb-5 text-h2 text-sky">Quotes</h2>
      {b.quotes.length === 0 ? <p className="text-muted">No quotes yet. <Link href="/portal/new" className="text-sky underline">Request a project</Link>.</p> : (
        <ul className="flex flex-col gap-2">
          {b.quotes.map((q) => (
            <li key={q.number} className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-line bg-midnight p-4 text-sm">
              <span className="text-mist"><span className="font-mono text-ice">{q.number}</span> · {date.format(q.createdAt)}</span>
              <span className="flex flex-wrap items-center gap-3">
                <Badge tone="sky">{QUOTE_STATUS[q.status]}</Badge>
                <strong className="text-ice">{formatMoney(q.totalMinor, q.currency)}</strong>
                <Link href={`/quote/${q.publicToken}`} className="text-sky underline">View</Link>
                <a href={`/quote/${q.publicToken}/pdf`} className="text-sky underline">PDF</a>
              </span>
            </li>
          ))}
        </ul>
      )}
    </PortalFrame>
  );
}

export default function BillingPage() {
  return <Suspense fallback={<Section tone="navy"><p className="text-muted">Loading…</p></Section>}><Billing /></Suspense>;
}
