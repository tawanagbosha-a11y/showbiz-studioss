import Link from "next/link";
import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { loadDashboard } from "@/lib/admin/dashboard";
import { launchStatus } from "@/lib/launch-status";
import { formatMoney } from "@/lib/money";
import { STAGE_LABEL } from "@/lib/portal/data";
import { ClientRef, Empty, fmtDate, Loading, PageTitle, Panel, Stat, StatusBadge } from "./ui";

async function Dashboard() {
  await requireAdmin();
  const [d, launch] = await Promise.all([loadDashboard(db), launchStatus(db)]);
  const other = Object.entries(d.revenueOther).map(([c, m]) => formatMoney(m, c)).join(" + ");
  const owed = Object.entries(d.outstanding).map(([c, m]) => formatMoney(m, c)).join(" · ");
  return (
    <>
      <div className="mb-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="New enquiries" value={d.newEnquiries.length} href="/admin/leads" tone={d.newEnquiries.length ? "sky" : "ice"} />
        <Stat label="Quotes awaiting reply" value={d.awaitingQuotes.length} href="/admin/pipeline" />
        <Stat label="Active projects" value={d.activeProjects.length} href="/admin/projects" />
        <Stat label="Overdue" value={d.overdue.count} tone={d.overdue.count ? "warning" : "ice"} sub="invoices, deadlines, stages" />
        <Stat label="Revenue this month" value={formatMoney(d.revenueUsd, "USD")} sub={other ? `+ ${other} (no FX rate)` : "received, in USD"} href="/admin/reports" />
        <Stat label="Outstanding" value={formatMoney(d.outstandingUsd, "USD")} sub={!owed ? "nothing owed" : Object.keys(d.outstanding).some((c) => c !== "USD") ? owed : "unpaid, sent invoices"} href="/admin/invoices?show=open" />
      </div>
      {!launch.mvpReady && (
        <Panel className="mb-6" title="Launch status" intro={`Site mode: ${launch.mode.toUpperCase()}. Green = live, grey = switched off on purpose (optional for the MVP), orange = needed to launch.`}>
          <ul className="grid gap-2 text-sm md:grid-cols-2">
            {launch.checks.map((c) => (
              <li key={c.label} className="flex gap-2">
                <span aria-hidden className={c.state === "ok" ? "text-success" : c.state === "off" ? "text-muted" : "text-warning"}>{c.state === "ok" ? "●" : c.state === "off" ? "○" : "▲"}</span>
                <span><span className="text-ice">{c.label}</span>{!c.mvp && <span className="text-muted"> (optional)</span>}: <span className="text-muted">{c.note}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {d.unread > 0 && (
        <p role="status" className="mb-6 rounded-sm border border-electric bg-royal px-4 py-3 text-sm text-ice">
          {d.unread} unread client {d.unread === 1 ? "message" : "messages"}: open the project to reply.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Overdue" intro={d.overdue.count ? undefined : "Nothing overdue. Nice."}>
          <ul className="flex flex-col gap-2 text-sm">
            {d.overdue.invoices.map((i) => (
              <li key={i.id} className="flex flex-wrap gap-x-3"><Link className="font-mono text-warning hover:underline" href={`/admin/invoices?q=${i.number}`}>{i.number}</Link><ClientRef clientId={i.client.clientId} /><span>{formatMoney(i.due, i.currency)} due {fmtDate.format(i.dueDate)}</span></li>
            ))}
            {d.overdue.projects.map((p) => (
              <li key={p.code} className="flex flex-wrap gap-x-3"><Link className="font-mono text-warning hover:underline" href={`/admin/projects/${p.code}`}>{p.code}</Link><span>{p.title}: deadline was {fmtDate.format(p.dueDate!)}</span></li>
            ))}
            {d.overdue.stages.map((s) => (
              <li key={`${s.project.code}-${s.name}`} className="flex flex-wrap gap-x-3"><Link className="font-mono text-warning hover:underline" href={`/admin/projects/${s.project.code}`}>{s.project.code}</Link><span>{STAGE_LABEL[s.name]} stage was due {fmtDate.format(s.dueDate!)}</span></li>
            ))}
          </ul>
        </Panel>
        <Panel title="New enquiries" action={<Link href="/admin/leads" className="text-sm text-sky underline">All leads</Link>}>
          {d.newEnquiries.length === 0 ? <Empty>No new enquiries.</Empty> : (
            <ul className="flex flex-col gap-2 text-sm">
              {d.newEnquiries.map((e) => (
                <li key={e.id}><span className="text-ice">{e.name}</span>{e.company && <span className="text-muted"> · {e.company}</span>} <span className="text-muted">· {e.country} · {e.services.join(", ") || "general"} · {fmtDate.format(e.createdAt)}</span></li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Quotes awaiting the client">
          {d.awaitingQuotes.length === 0 ? <Empty>No open quotes.</Empty> : (
            <ul className="flex flex-col gap-2 text-sm">
              {d.awaitingQuotes.map((q) => (
                <li key={q.id}><span className="font-mono text-sky">{q.number}</span> <span className="text-ice">{q.enquiry?.name}</span> <span className="text-muted">· {formatMoney(q.totalMinor, q.currency)} · expires {fmtDate.format(q.validUntil)}</span></li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Active projects" action={<Link href="/admin/projects" className="text-sm text-sky underline">All projects</Link>}>
          {d.activeProjects.length === 0 ? <Empty>No active projects.</Empty> : (
            <ul className="flex flex-col gap-3 text-sm">
              {d.activeProjects.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link className="font-mono text-sky hover:underline" href={`/admin/projects/${p.code}`}>{p.code}</Link>
                  <span className="text-ice">{p.title}</span>
                  <StatusBadge status={p.status} />
                  <ClientRef clientId={p.client.clientId} />
                  {p.dueDate && <span className="text-muted">due {fmtDate.format(p.dueDate)}</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

export default function AdminHome() {
  return (
    <Section tone="navy">
      <PageTitle title="Dashboard" intro="Today at a glance. Money is shown in USD using the exchange rates in Rates; anything without a rate is listed separately." />
      <Suspense fallback={<Loading />}><Dashboard /></Suspense>
    </Section>
  );
}
