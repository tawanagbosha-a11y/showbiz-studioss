import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { loadReport, type Breakdown } from "@/lib/admin/reports";
import { formatMoney } from "@/lib/money";
import { Empty, Loading, PageTitle, Panel, pct, Stat } from "../ui";

const field = "rounded-xs border-2 border-line bg-navy px-3 py-2 text-base text-mist";
const LABELS: Record<string, string> = { SPORTS: "Sports", FASHION: "Fashion", CORPORATE: "Corporate", OTHER: "Other" };

function Bars({ rows, label }: { rows: Breakdown; label?: (k: string) => string }) {
  if (rows.length === 0) return <Empty>No payments in this period.</Empty>;
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key} className="text-sm">
          <div className="mb-1 flex justify-between gap-3"><span className="text-ice">{label ? label(r.key) : r.key}</span><span className="text-mist">{formatMoney(r.usdMinor, "USD")} <span className="text-muted">· {pct(r.share)}</span></span></div>
          <div className="h-2 rounded-full bg-royal" aria-hidden><div className="h-2 rounded-full bg-electric" style={{ width: `${Math.max(2, r.share * 100)}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

async function Report({ searchParams }: { searchParams: PageProps<"/admin/reports">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const now = new Date();
  const ok = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const fromStr = ok(sp.from) ? (sp.from as string) : `${now.getUTCFullYear()}-01-01`;
  const toStr = ok(sp.to) ? (sp.to as string) : now.toISOString().slice(0, 10);
  const from = new Date(`${fromStr}T00:00:00Z`), to = new Date(new Date(`${toStr}T00:00:00Z`).getTime() + 86_400_000);
  const [r, services] = await Promise.all([loadReport(db, from, to), db.service.findMany({ select: { slug: true, name: true } })]);
  const serviceName = new Map(services.map((s) => [s.slug, s.name]));
  const other = Object.entries(r.unconverted).map(([c, m]) => formatMoney(m, c)).join(", ");

  return (
    <>
      <form className="mb-8 flex flex-wrap items-end gap-3" action="/admin/reports">
        <label className="flex flex-col gap-1 text-sm font-semibold text-ice">From<input type="date" name="from" defaultValue={fromStr} className={field} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ice">To<input type="date" name="to" defaultValue={toStr} className={field} /></label>
        <button className="rounded-xs bg-electric px-4 py-2.5 text-sm font-bold uppercase tracking-widest text-midnight">Show</button>
      </form>
      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Revenue received" value={formatMoney(r.totalUsd, "USD")} sub={other ? `+ ${other} without an FX rate` : "converted to USD"} />
        <Stat label="Leads" value={r.leads} />
        <Stat label="Lead → client" value={pct(r.leadToClient)} sub="enquiries that became clients" tone="sky" />
        <Stat label="Quotes accepted" value={pct(r.quoteAcceptance)} sub={`of ${r.quotesSent} sent`} tone="sky" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Revenue by industry"><Bars rows={r.byIndustry} label={(k) => LABELS[k] ?? k} /></Panel>
        <Panel title="Revenue by country"><Bars rows={r.byCountry} /></Panel>
        <Panel title="Revenue by service" intro="A payment on a project with several services is split evenly between them."><Bars rows={r.byService} label={(k) => serviceName.get(k) ?? k} /></Panel>
        <Panel title="Lead sources">
          {r.leadSources.length === 0 ? <Empty>No leads in this period.</Empty> : (
            <ul className="flex flex-col gap-2 text-sm">
              {r.leadSources.map((s) => <li key={s.key} className="flex justify-between gap-3"><span className="text-ice">{s.key}</span><span className="text-mist">{s.leads} leads · {s.clients} clients <span className="text-muted">({pct(s.rate)})</span></span></li>)}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

export default function ReportsPage(props: PageProps<"/admin/reports">) {
  return (
    <Section tone="navy">
      <PageTitle title="Reports" intro="Money actually received in the period, converted to USD with the exchange rates in Rates (placeholder rates make these estimates)." />
      <Suspense fallback={<Loading />}><Report searchParams={props.searchParams} /></Suspense>
    </Section>
  );
}
