import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { db } from "@/lib/db";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/money";
import { requireClient } from "@/lib/portal/auth";
import { getDashboard, STAGE_LABEL, STAGES } from "@/lib/portal/data";
import { PortalFrame } from "./PortalFrame";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function Dashboard() {
  const { user, client } = await requireClient();
  const d = await getDashboard(db, client.id);
  const balance = Object.entries(d.balance);
  const active = d.projects.filter((p) => p.status !== "CANCELLED");

  return (
    <PortalFrame clientId={client.clientId} active="dashboard">
      <SectionHeader level={1} eyebrow="Client portal" title={`Welcome, ${client.name.split(" ")[0]}.`} />

      <dl className="mb-12 grid gap-4 sm:grid-cols-3">
        <div className="rounded-sm border border-line bg-midnight p-5">
          <dt className="eyebrow mb-2">Active projects</dt>
          <dd className="font-display text-3xl text-ice">{active.filter((p) => p.status !== "DELIVERED" && p.status !== "PAID").length}</dd>
        </div>
        <div className="rounded-sm border border-line bg-midnight p-5">
          <dt className="eyebrow mb-2">Balance due</dt>
          <dd className="font-display text-3xl text-ice">{balance.length ? balance.map(([c, v]) => formatMoney(v, c)).join(" + ") : "Nothing due"}</dd>
          {balance.length > 0 && <Link href="/portal/billing" className="mt-1 inline-block text-sm text-sky underline">See invoices</Link>}
        </div>
        <div className="rounded-sm border border-line bg-midnight p-5">
          <dt className="eyebrow mb-2">New messages</dt>
          <dd className="font-display text-3xl text-ice">{d.unreadMessages}</dd>
        </div>
      </dl>

      {!user.passwordHash && (
        <p className="mb-10 rounded-sm border border-line bg-royal/30 p-4 text-sm text-muted">
          Tip: you can keep signing in with email links, or <Link href="/portal/security" className="text-sky underline">set a password and two-step sign-in</Link>.
        </p>
      )}

      <h2 className="heading mb-6 text-h2 text-sky">Your projects</h2>
      {d.projects.length === 0 ? (
        <div className="rounded-sm border border-line bg-midnight p-6">
          <p className="text-muted">No projects yet. Once you accept a quote and the deposit is in, your project appears here with every stage, file and message.</p>
          <div className="mt-5"><Button href="/portal/new">Request a project</Button></div>
        </div>
      ) : (
        <ul className="grid gap-5 lg:grid-cols-2">
          {d.projects.map((p) => {
            const at = STAGES.indexOf(p.stage);
            return (
              <li key={p.id} className="flex flex-col gap-4 rounded-sm border border-line bg-midnight p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold tracking-widest text-sky">{p.code}</span>
                  <Badge tone="sky">{STAGE_LABEL[p.stage]}</Badge>
                  {p.dueDate && <span className="text-xs text-muted">Due {date.format(p.dueDate)}</span>}
                </div>
                <h3 className="heading text-h3 text-ice"><Link href={`/portal/projects/${p.code}`} className="hover:underline">{p.title}</Link></h3>
                <ol className="grid grid-cols-6 gap-1" aria-label={`Stage ${at + 1} of 6: ${STAGE_LABEL[p.stage]}`}>
                  {STAGES.map((s, i) => <li key={s} className={cn("h-1.5 rounded-stamp", i < at ? "bg-sky" : i === at ? "bg-electric" : "bg-line")} />)}
                </ol>
                <p className="text-sm text-muted">Revisions used: {p.revisionsUsed} of {p.revisionLimit}</p>
                <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-line pt-4">
                  <span className="eyebrow">Next</span>
                  <Link href={p.next.href} className={cn("font-semibold underline-offset-4 hover:underline", p.next.tone === "action" ? "text-electric" : "text-mist")}>{p.next.label} →</Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </PortalFrame>
  );
}

export default function PortalPage() {
  return (
    <Suspense fallback={<Section tone="navy"><p className="text-muted">Loading your portal…</p></Section>}>
      <Dashboard />
    </Suspense>
  );
}
