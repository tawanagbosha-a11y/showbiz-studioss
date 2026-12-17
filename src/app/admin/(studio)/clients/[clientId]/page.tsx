import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Input, Select, Textarea } from "@/components/ui/Field";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { balanceDue, invoiceTotals } from "@/lib/portal/billing";
import { formatMoney } from "@/lib/money";
import { AdminForm } from "../../AdminForm";
import { NewProjectFields } from "../../projects/NewProjectFields";
import { createProjectAction } from "../../projects/actions";
import { Empty, fmtDate, fmtDateTime, INDUSTRIES, Loading, Panel, StatusBadge, TableWrap } from "../../ui";
import { saveClientNotes, updateClient } from "../actions";

async function Profile({ params }: { params: PageProps<"/admin/clients/[clientId]">["params"] }) {
  await requireAdmin();
  const { clientId } = await params;
  const c = await db.client.findFirst({
    where: { clientId, deletedAt: null },
    include: {
      user: { select: { lastLoginAt: true, twoFactorEnabledAt: true } },
      enquiries: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } },
      quotes: { where: { deletedAt: null }, orderBy: { createdAt: "desc" }, include: { project: { select: { code: true } } } },
      projects: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } },
      invoices: { where: { deletedAt: null }, orderBy: { createdAt: "desc" }, include: { payments: { where: { deletedAt: null } }, project: { select: { code: true } } } },
      reviews: { where: { deletedAt: null } },
    },
  });
  if (!c) notFound();
  const ids = [c.id, ...c.projects.map((p) => p.id), ...c.invoices.map((i) => i.id), ...c.quotes.map((q) => q.id), ...c.enquiries.map((e) => e.id)];
  const [activity, services] = await Promise.all([
    db.activityLog.findMany({ where: { entityId: { in: ids } }, orderBy: { createdAt: "desc" }, take: 40, include: { actor: { select: { name: true, email: true, role: true } } } }),
    db.service.findMany({ where: { deletedAt: null, active: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } }),
  ]);
  const owed = balanceDue(c.invoices);

  return (
    <>
      <div className="mb-8">
        <p className="eyebrow mb-2"><Link href="/admin/clients" className="hover:underline">Clients</Link></p>
        <p className="font-mono text-2xl font-bold tracking-widest text-sky">{c.clientId}</p>
        <h1 className="heading text-h1 text-ice">{c.name}{c.company && <span className="text-muted"> · {c.company}</span>}</h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="sky">{c.industry}</Badge>
          {c.tags.map((t) => <Badge key={t}>{t}</Badge>)}
          {Object.entries(owed).map(([cur, m]) => <Badge key={cur} tone="placeholder">Owes {formatMoney(m, cur)}</Badge>)}
        </div>
        <p className="mt-3 text-sm text-muted">
          Client since {fmtDate.format(c.createdAt)} · {c.user?.lastLoginAt ? `last portal visit ${fmtDate.format(c.user.lastLoginAt)}` : "never signed in to the portal"}
          {c.user?.twoFactorEnabledAt && " · 2-step on"} · consent {c.consentAt ? `${fmtDate.format(c.consentAt)} (${c.consentVersion})` : "not recorded"}
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Projects">
            {c.projects.length === 0 ? <Empty>No projects yet.</Empty> : (
              <ul className="flex flex-col gap-2 text-sm">
                {c.projects.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Link className="font-mono text-sky hover:underline" href={`/admin/projects/${p.code}`}>{p.code}</Link>
                    <span className="text-ice">{p.title}</span><StatusBadge status={p.status} />
                    {p.dueDate && <span className="text-muted">due {fmtDate.format(p.dueDate)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <details className="mt-5 border-t border-line pt-4">
              <summary className="cursor-pointer text-sm font-bold text-sky">Start a project without a quote</summary>
              <AdminForm action={createProjectAction} submit="Create project" resetOnSuccess className="mt-4">
                <input type="hidden" name="clientId" value={c.id} />
                <NewProjectFields services={services} />
              </AdminForm>
            </details>
          </Panel>

          <Panel title="Invoices" action={<Link href={`/admin/invoices?q=${c.clientId}`} className="text-sm text-sky underline">Manage</Link>}>
            {c.invoices.length === 0 ? <Empty>No invoices yet.</Empty> : (
              <TableWrap>
                <thead><tr><th>Number</th><th>Project</th><th>Type</th><th>Total</th><th>Due</th><th>Status</th></tr></thead>
                <tbody>
                  {c.invoices.map((i) => {
                    const t = invoiceTotals(i);
                    return (
                      <tr key={i.id}>
                        <td className="font-mono text-sky">{i.number}</td><td className="font-mono">{i.project?.code ?? "—"}</td><td>{i.type.toLowerCase()}</td>
                        <td>{formatMoney(t.total, i.currency)}</td><td>{t.due ? formatMoney(t.due, i.currency) : "—"}</td><td><StatusBadge status={i.status} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            )}
          </Panel>

          <Panel title="Quotes and enquiries">
            {c.quotes.length + c.enquiries.length === 0 ? <Empty>None.</Empty> : (
              <ul className="flex flex-col gap-2 text-sm">
                {c.quotes.map((q) => (
                  <li key={q.id} className="flex flex-wrap items-center gap-x-3"><span className="font-mono text-sky">{q.number}</span><span>{formatMoney(q.totalMinor, q.currency)}</span><StatusBadge status={q.status} /><span className="text-muted">{fmtDate.format(q.createdAt)}</span>{q.project && <Link href={`/admin/projects/${q.project.code}`} className="font-mono text-sky underline">{q.project.code}</Link>}</li>
                ))}
                {c.enquiries.map((e) => (
                  <li key={e.id} className="text-muted">Enquiry {fmtDate.format(e.createdAt)} · {e.services.join(", ") || "general"} · source: {e.source ?? "not recorded"}{e.message && <span className="block text-mist">“{e.message}”</span>}</li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="History" intro="Everything done on this client, their projects, quotes and invoices.">
            {activity.length === 0 ? <Empty>Nothing logged yet.</Empty> : (
              <ol className="flex flex-col gap-1.5 text-sm">
                {activity.map((a) => (
                  <li key={a.id} className="flex flex-wrap gap-x-3">
                    <span className="w-28 shrink-0 text-muted">{fmtDateTime.format(a.createdAt)}</span>
                    <span className="font-mono text-ice">{a.action}</span>
                    <span className="text-muted">{a.actor ? (a.actor.role === "ADMIN" ? "studio" : "client") : "system"}</span>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Internal notes" intro="Only the studio sees these.">
            <AdminForm action={saveClientNotes} submit="Save notes">
              <input type="hidden" name="id" value={c.id} />
              <Textarea label="Notes" name="notes" rows={6} defaultValue={c.notes ?? ""} />
            </AdminForm>
          </Panel>
          <Panel title="Details">
            <AdminForm action={updateClient}>
              <input type="hidden" name="id" value={c.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Name" name="name" required defaultValue={c.name} />
                <Input label="Company" name="company" defaultValue={c.company ?? ""} />
                <Input label="Email (also their portal login)" name="email" type="email" required defaultValue={c.email} className="sm:col-span-2" />
                <Input label="Phone" name="phone" defaultValue={c.phone ?? ""} />
                <Input label="WhatsApp" name="whatsapp" defaultValue={c.whatsapp ?? ""} />
                <Select label="Industry" name="industry" defaultValue={c.industry} options={INDUSTRIES} />
                <Input label="Country (2 letters)" name="country" required maxLength={2} defaultValue={c.country} />
                <Input label="City" name="city" defaultValue={c.city ?? ""} />
                <Input label="Currency" name="currency" required maxLength={3} defaultValue={c.currency} />
                <Input label="Lead source" name="source" defaultValue={c.source ?? ""} hint="e.g. Instagram, referral" />
                <Input label="Tags" name="tags" defaultValue={c.tags.join(", ")} hint="Comma separated, e.g. vip, hockey" />
              </div>
            </AdminForm>
          </Panel>
          {c.reviews.length > 0 && (
            <Panel title="Reviews">
              {c.reviews.map((r) => <p key={r.id} className="text-sm">{"★".repeat(r.rating)} {r.body && `“${r.body}”`} <span className="text-muted">{r.approvedForPublicAt ? "· may be published" : "· private"}</span></p>)}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

export default function ClientPage(props: PageProps<"/admin/clients/[clientId]">) {
  return (
    <Section tone="navy">
      <Suspense fallback={<Loading />}><Profile params={props.params} /></Suspense>
    </Section>
  );
}
