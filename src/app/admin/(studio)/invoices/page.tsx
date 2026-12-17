import Link from "next/link";
import { Suspense } from "react";
import type { InvoiceStatus, Prisma } from "@prisma/client";
import { Input, Select } from "@/components/ui/Field";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { isOverdue } from "@/lib/admin/billing";
import { invoiceTotals } from "@/lib/portal/billing";
import { formatMoney } from "@/lib/money";
import { AdminForm } from "../AdminForm";
import { ClientRef, Empty, fmtDate, isoDate, Loading, PageTitle, Panel, StatusBadge } from "../ui";
import { createInvoiceAction, markPaidAction, reviewProofAction, sendInvoiceAction, voidInvoiceAction } from "./actions";

const SHOW: Record<string, { label: string; statuses?: InvoiceStatus[] }> = {
  open: { label: "Open", statuses: ["DRAFT", "SENT", "OVERDUE"] },
  paid: { label: "Paid", statuses: ["PAID"] },
  void: { label: "Void", statuses: ["VOID"] },
  all: { label: "All" },
};
const METHODS = [{ value: "BANK_TRANSFER", label: "Bank transfer" }, { value: "MOBILE_MONEY", label: "Mobile money (EcoCash…)" }, { value: "CASH", label: "Cash" }, { value: "CARD", label: "Card" }, { value: "OTHER", label: "Other" }];
const PROVIDER: Record<string, string> = { manual: "recorded by you", proof: "client proof", paynow: "Paynow" };
const field = "rounded-xs border-2 border-line bg-navy px-3 py-2 text-base text-mist";

async function Invoices({ searchParams }: { searchParams: PageProps<"/admin/invoices">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const showKey = typeof sp.show === "string" && SHOW[sp.show] ? sp.show : "open";
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const where: Prisma.InvoiceWhereInput = { deletedAt: null, ...(SHOW[showKey].statuses ? { status: { in: SHOW[showKey].statuses } } : {}) };
  if (q) where.OR = [
    { number: { contains: q, mode: "insensitive" } },
    { client: { clientId: { contains: q, mode: "insensitive" } } },
    { client: { name: { contains: q, mode: "insensitive" } } },
    { project: { code: { contains: q, mode: "insensitive" } } },
  ];
  const now = new Date();
  const today = isoDate(now);
  const [invoices, clients, projects, proofs] = await Promise.all([
    db.invoice.findMany({
      where, orderBy: { createdAt: "desc" }, take: 200,
      include: { client: { select: { clientId: true, name: true } }, project: { select: { code: true } }, payments: { where: { deletedAt: null }, orderBy: { createdAt: "asc" } } },
    }),
    db.client.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, clientId: true, name: true, currency: true } }),
    db.project.findMany({ where: { deletedAt: null, status: { not: "CANCELLED" } }, orderBy: { createdAt: "desc" }, select: { id: true, code: true, title: true, client: { select: { clientId: true } } } }),
    db.payment.findMany({
      where: { provider: "proof", status: "PENDING", deletedAt: null }, orderBy: { createdAt: "asc" },
      include: { proofFiles: { where: { deletedAt: null } }, invoice: { include: { client: { select: { clientId: true, name: true } }, payments: { where: { deletedAt: null } } } } },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <nav aria-label="Filter invoices" className="flex flex-wrap gap-2">
          {Object.entries(SHOW).map(([k, v]) => (
            <Link key={k} href={`/admin/invoices?show=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={k === showKey ? "page" : undefined}
              className={k === showKey ? "rounded-stamp bg-sky px-3 py-1 text-xs font-bold uppercase tracking-widest text-midnight" : "rounded-stamp border border-line px-3 py-1 text-xs font-bold uppercase tracking-widest text-muted hover:text-ice"}>{v.label}</Link>
          ))}
        </nav>
        <form role="search" action="/admin/invoices" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="show" value={showKey} />
          <label className="flex flex-col gap-1 text-sm font-semibold text-ice">Find<input name="q" defaultValue={q} placeholder="INV-, SBZ-, P-, name" className={field} /></label>
          <button className="rounded-xs bg-electric px-4 py-2.5 text-sm font-bold uppercase tracking-widest text-midnight">Go</button>
        </form>
      </div>

      {proofs.length > 0 && (
        <Panel title={`Proof of payment to check (${proofs.length})`} intro="Clients who paid by transfer sent these. Check the money arrived, then approve (it counts as paid and a receipt goes out) or reject with a reason.">
          <ul className="flex flex-col gap-4">
            {proofs.map((p) => (
              <li key={p.id} className="rounded-sm border border-electric/60 p-4">
                <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <strong className="text-ice">{formatMoney(p.amountMinor, p.currency)}</strong>
                  <span className="font-mono text-sky">{p.invoice.number}</span>
                  <ClientRef clientId={p.invoice.client.clientId} name={p.invoice.client.name} />
                  <span className="text-muted">{p.method.replace("_", " ").toLowerCase()}{p.reference && ` · ref ${p.reference}`} · sent {fmtDate.format(p.createdAt)}</span>
                  <span className="text-muted">· still due {formatMoney(invoiceTotals({ ...p.invoice, payments: p.invoice.payments.filter((x) => x.id !== p.id) }).due, p.currency)}</span>
                </p>
                <p className="mt-2 flex flex-wrap gap-3 text-sm">
                  {p.proofFiles.map((f) => <a key={f.id} href={`/admin/invoices/proof/${f.id}`} target="_blank" rel="noopener" className="font-semibold text-sky underline">View proof: {f.filename}</a>)}
                </p>
                <div className="mt-3 flex flex-wrap items-start gap-4">
                  <AdminForm action={reviewProofAction} submit="Approve: money received"><input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="decision" value="approve" /></AdminForm>
                  <details className="min-w-0 flex-1 basis-64">
                    <summary className="cursor-pointer py-1.5 text-sm font-bold text-sky">Reject…</summary>
                    <AdminForm action={reviewProofAction} submit="Reject and tell the client" className="mt-3">
                      <input type="hidden" name="paymentId" value={p.id} /><input type="hidden" name="decision" value="reject" />
                      <Input label="Reason (sent to the client)" name="reason" required placeholder="e.g. no matching transfer in our account yet" />
                    </AdminForm>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {invoices.length === 0 ? <Empty>No invoices here.</Empty> : (
        <ul className="flex flex-col gap-3">
          {invoices.map((i) => {
            const t = invoiceTotals(i);
            const late = isOverdue(i, now) && t.due > 0;
            return (
              <li key={i.id} className="rounded-sm border border-line bg-midnight p-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="font-mono text-lg font-bold text-sky">{i.number}</span>
                  <StatusBadge status={late ? "OVERDUE" : i.status} />
                  <ClientRef clientId={i.client.clientId} name={i.client.name} />
                  {i.project && <Link href={`/admin/projects/${i.project.code}`} className="font-mono text-sm text-sky hover:underline">{i.project.code}</Link>}
                  <span className="text-sm text-muted">{i.type.toLowerCase()}</span>
                </div>
                <p className="mt-2 text-sm">
                  <span className="text-ice">{formatMoney(t.total, i.currency)}</span>
                  {i.taxMinor > 0 && <span className="text-muted"> (incl. {formatMoney(i.taxMinor, i.currency)} tax)</span>}
                  {t.paid > 0 && <span className="text-muted"> · paid {formatMoney(t.paid, i.currency)}</span>}
                  {t.due > 0 && i.status !== "VOID" && <span className={late ? "font-semibold text-warning" : "text-mist"}> · {formatMoney(t.due, i.currency)} due {fmtDate.format(i.dueDate)}</span>}
                  {i.sentAt && <span className="text-muted"> · sent {fmtDate.format(i.sentAt)}</span>}
                </p>
                {i.payments.length > 0 && (
                  <ul className="mt-1 text-xs text-muted">
                    {i.payments.filter((p) => p.status !== "FAILED" || p.provider === "proof").map((p) => (
                      <li key={p.id}>
                        {fmtDate.format(p.receivedAt ?? p.createdAt)} · {formatMoney(p.amountMinor, p.currency)}{p.feeMinor > 0 && ` (+${formatMoney(p.feeMinor, p.currency)} fee)`} · {p.method.replace("_", " ").toLowerCase()} · {PROVIDER[p.provider] ?? p.provider} · {p.status === "PENDING" ? (p.provider === "proof" ? "proof to check" : "waiting for Paynow") : p.status.toLowerCase()}
                        {(p.providerRef || p.reference) && ` · ref ${p.providerRef ?? p.reference}`}
                        {p.note && ` · ${p.note}`}
                        {p.receiptNumber && <> · <a href={`/admin/receipts/${p.receiptNumber}/pdf`} className="text-sky underline">{p.receiptNumber}</a></>}
                      </li>
                    ))}
                  </ul>
                )}
                {i.status !== "VOID" && (
                  <div className="mt-3 flex flex-wrap items-start gap-4">
                    {i.status !== "PAID" && (
                      <AdminForm action={sendInvoiceAction} submit={i.status === "DRAFT" ? "Send to client" : "Send reminder"}><input type="hidden" name="invoiceId" value={i.id} /></AdminForm>
                    )}
                    {t.due > 0 && (
                      <details className="min-w-0 flex-1 basis-72">
                        <summary className="cursor-pointer py-1.5 text-sm font-bold text-sky">Record payment received</summary>
                        <AdminForm action={markPaidAction} submit="Record payment" className="mt-3">
                          <input type="hidden" name="invoiceId" value={i.id} />
                          <div className="grid gap-3 sm:grid-cols-2">
                            <Select label="Method" name="method" options={METHODS} />
                            <Input label={`Amount (${i.currency})`} name="amount" inputMode="decimal" defaultValue={(t.due / 100).toFixed(2)} hint="Lower it for a part payment" />
                            <Input label="Date received" name="receivedAt" type="date" required defaultValue={today} />
                            <Input label="Reference" name="reference" hint="Bank or EcoCash reference" />
                            <label className="flex flex-col gap-2 text-sm font-semibold text-ice sm:col-span-2">Proof of payment (optional)
                              <input type="file" name="proof" accept=".jpg,.jpeg,.png,.webp,.pdf" className="text-sm text-muted file:mr-3 file:rounded-xs file:border-0 file:bg-electric file:px-3 file:py-1.5 file:font-bold file:text-midnight" />
                            </label>
                          </div>
                        </AdminForm>
                      </details>
                    )}
                    {t.paid === 0 && <AdminForm action={voidInvoiceAction} submit="Void"><input type="hidden" name="invoiceId" value={i.id} /></AdminForm>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Panel title="New invoice" intro="Deposit and balance invoices for quoted projects are drafted for you on the project page. Use this for anything else.">
        {clients.length === 0 ? <Empty>No clients yet.</Empty> : (
          <AdminForm action={createInvoiceAction} submit="Draft invoice" resetOnSuccess>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Select label="Client" name="clientId" required options={[{ value: "", label: "Choose…" }, ...clients.map((c) => ({ value: c.id, label: `${c.clientId} · ${c.name} (${c.currency})` }))]} />
              <Select label="Project (optional)" name="projectId" options={[{ value: "", label: "None" }, ...projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.client.clientId} · ${p.title}` }))]} />
              <Select label="Type" name="type" defaultValue="EXTRA" options={[{ value: "DEPOSIT", label: "Deposit" }, { value: "BALANCE", label: "Balance" }, { value: "EXTRA", label: "Extra (revisions, rush…)" }]} />
              <Input label="Currency" name="currency" required maxLength={3} defaultValue="USD" />
              <Input label="Amount (before tax)" name="amount" required inputMode="decimal" placeholder="100.00" />
              <Input label="Tax" name="tax" inputMode="decimal" placeholder="0" />
              <Input label="Due date" name="dueDate" type="date" required defaultValue={isoDate(new Date(now.getTime() + 7 * 86_400_000))} />
            </div>
          </AdminForm>
        )}
      </Panel>

      <Panel title="Export for accounting" intro="CSV files open in Excel, Google Sheets, Xero, QuickBooks and Sage. Amounts are plain numbers with a currency column.">
        <form action="/admin/invoices/export" method="get" className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold text-ice">What
            <select name="what" className={field}><option value="invoices">Invoices</option><option value="payments">Payments received</option></select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ice">From<input type="date" name="from" className={field} defaultValue={`${now.getUTCFullYear()}-01-01`} /></label>
          <label className="flex flex-col gap-1 text-sm font-semibold text-ice">To<input type="date" name="to" className={field} defaultValue={today} /></label>
          <button className="rounded-xs bg-electric px-4 py-2.5 text-sm font-bold uppercase tracking-widest text-midnight">Download CSV</button>
        </form>
      </Panel>
    </div>
  );
}

export default function InvoicesPage(props: PageProps<"/admin/invoices">) {
  return (
    <Section tone="navy">
      <PageTitle title="Invoices" intro="Create, send and mark invoices paid. Every confirmed payment gets a numbered PDF receipt, emailed to the client. Recording a deposit moves the project to Deposit paid; clearing everything on a delivered project unlocks the final files." />
      <Suspense fallback={<Loading />}><Invoices searchParams={props.searchParams} /></Suspense>
    </Section>
  );
}
