import Link from "next/link";
import { Suspense } from "react";
import type { ProjectStatus } from "@prisma/client";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { formatMoney } from "@/lib/money";
import { currentStage, STAGE_LABEL } from "@/lib/portal/data";
import { AdminForm } from "../AdminForm";
import { ClientRef, Empty, fmtDate, Loading, PageTitle, Panel, StatusBadge } from "../ui";
import { createProjectAction, createProjectFromQuoteAction } from "./actions";
import { NewProjectFields } from "./NewProjectFields";

const FILTERS: { key: string; label: string; statuses: ProjectStatus[] }[] = [
  { key: "active", label: "Active", statuses: ["AWAITING_DEPOSIT", "DEPOSIT_PAID", "IN_PROGRESS", "REVISIONS"] },
  { key: "delivered", label: "Delivered", statuses: ["DELIVERED"] },
  { key: "paid", label: "Paid", statuses: ["PAID"] },
  { key: "cancelled", label: "Cancelled", statuses: ["CANCELLED"] },
];

async function Projects({ searchParams }: { searchParams: PageProps<"/admin/projects">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const filter = FILTERS.find((x) => x.key === sp.show) ?? FILTERS[0];
  const now = new Date();
  const [projects, readyQuotes, clients, services] = await Promise.all([
    db.project.findMany({
      where: { deletedAt: null, status: { in: filter.statuses } },
      orderBy: [{ dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      include: {
        client: { select: { clientId: true, name: true } },
        stages: { select: { name: true, status: true } },
        _count: { select: { messages: { where: { readAt: null, deletedAt: null, author: { role: "CLIENT" } } }, revisions: { where: { status: { not: "DONE" }, deletedAt: null } } } },
      },
    }),
    db.quote.findMany({ where: { deletedAt: null, status: "ACCEPTED", project: null, clientId: { not: null } }, include: { client: { select: { clientId: true, name: true } } }, orderBy: { acceptedAt: "desc" } }),
    db.client.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, select: { id: true, clientId: true, name: true } }),
    db.service.findMany({ where: { deletedAt: null, active: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      {readyQuotes.length > 0 && (
        <Panel title="Accepted quotes waiting for a project" intro="Creating the project sets up the six stages and drafts the deposit invoice for you to send.">
          <ul className="flex flex-col gap-3">
            {readyQuotes.map((q) => (
              <li key={q.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3 last:border-0">
                <span className="flex flex-wrap items-center gap-x-3 text-sm"><span className="font-mono text-sky">{q.number}</span><ClientRef clientId={q.client!.clientId} name={q.client!.name} /><span>{formatMoney(q.totalMinor, q.currency)}</span><span className="text-muted">deposit {formatMoney(q.depositMinor, q.currency)}</span></span>
                <AdminForm action={createProjectFromQuoteAction} submit="Create project"><input type="hidden" name="quoteId" value={q.id} /></AdminForm>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <nav aria-label="Filter projects" className="flex flex-wrap gap-2">
        {FILTERS.map((x) => (
          <Link key={x.key} href={`/admin/projects?show=${x.key}`} aria-current={x.key === filter.key ? "page" : undefined}
            className={x.key === filter.key ? "rounded-stamp bg-sky px-3 py-1 text-xs font-bold uppercase tracking-widest text-midnight" : "rounded-stamp border border-line px-3 py-1 text-xs font-bold uppercase tracking-widest text-muted hover:text-ice"}>{x.label}</Link>
        ))}
      </nav>

      {projects.length === 0 ? <Empty>No {filter.label.toLowerCase()} projects.</Empty> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {projects.map((p) => {
            const late = p.dueDate && p.dueDate < now && filter.key === "active";
            return (
              <li key={p.id} className="flex min-w-0 flex-col gap-2 rounded-sm border border-line bg-midnight p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/projects/${p.code}`} className="font-mono text-lg font-bold tracking-wider text-sky hover:underline">{p.code}</Link>
                  <StatusBadge status={p.status} />
                  {p._count.messages > 0 && <StatusBadge status="NEW" label={`${p._count.messages} unread`} />}
                  {p._count.revisions > 0 && <StatusBadge status="REVISIONS" label={`${p._count.revisions} open revision${p._count.revisions > 1 ? "s" : ""}`} />}
                </div>
                <h2 className="heading text-h3"><Link href={`/admin/projects/${p.code}`} className="text-ice hover:underline">{p.title}</Link></h2>
                <ClientRef clientId={p.client.clientId} name={p.client.name} />
                <p className="text-sm text-muted">
                  Stage: <span className="text-mist">{STAGE_LABEL[currentStage(p.stages)]}</span> · revisions {p.revisionsUsed}/{p.revisionLimit}
                  {p.dueDate && <span className={late ? "font-semibold text-warning" : ""}> · {late ? "overdue since" : "due"} {fmtDate.format(p.dueDate)}</span>}
                  {!p.briefSubmittedAt && p.status !== "CANCELLED" && " · brief not sent yet"}
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <Panel title="Start a project without a quote">
        {clients.length === 0 ? <Empty>Approve a lead first: projects belong to clients.</Empty> : (
          <AdminForm action={createProjectAction} submit="Create project" resetOnSuccess>
            <NewProjectFields services={services} clients={clients} />
          </AdminForm>
        )}
      </Panel>
    </div>
  );
}

export default function ProjectsPage(props: PageProps<"/admin/projects">) {
  return (
    <Section tone="navy">
      <PageTitle title="Projects" intro="Open a project to set stages and deadlines, upload proofs and finals, reply to the client and keep internal notes." />
      <Suspense fallback={<Loading />}><Projects searchParams={props.searchParams} /></Suspense>
    </Section>
  );
}
