import Link from "next/link";
import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { enquiryColumn, PIPELINE, PIPELINE_LABEL, projectColumn, type PipelineColumn } from "@/lib/admin/pipeline";
import { formatMoney } from "@/lib/money";
import { AdminForm } from "../AdminForm";
import { fmtDate, Loading, PageTitle } from "../ui";
import { moveCard } from "./actions";

type Card = { key: string; kind: "project" | "enquiry"; id: string; title: string; sub: string; href?: string; clientId?: string; value?: string; note?: string; col: PipelineColumn };

const sel = "rounded-xs border border-line bg-navy px-2 py-1.5 text-sm text-mist";
const PAID_DAYS = 60;

async function Board() {
  await requireAdmin();
  const since = new Date(new Date().getTime() - PAID_DAYS * 86_400_000);
  const [enquiries, projects] = await Promise.all([
    db.enquiry.findMany({
      where: { deletedAt: null, status: { not: "CLOSED" }, quotes: { none: { project: { isNot: null } } } },
      orderBy: { createdAt: "desc" }, take: 150,
      include: { client: { select: { clientId: true } }, quotes: { where: { deletedAt: null }, orderBy: { createdAt: "desc" }, select: { number: true, status: true, totalMinor: true, currency: true, validUntil: true } } },
    }),
    db.project.findMany({
      where: { deletedAt: null, status: { not: "CANCELLED" }, OR: [{ status: { not: "PAID" } }, { updatedAt: { gte: since } }] },
      orderBy: { updatedAt: "desc" },
      include: { client: { select: { clientId: true, name: true } }, quote: { select: { totalMinor: true, currency: true } } },
    }),
  ]);

  const cards: Card[] = [];
  for (const e of enquiries) {
    const q = e.quotes[0];
    const col = enquiryColumn(e.status, e.quotes.some((x) => x.status === "SENT" || x.status === "ACCEPTED"));
    if (!col) continue;
    cards.push({
      key: `e-${e.id}`, kind: "enquiry", id: e.id, col, title: e.name, clientId: e.client?.clientId,
      sub: `${e.company ? `${e.company} · ` : ""}${e.services.join(", ") || "general enquiry"}`,
      value: q ? `${q.number} · ${formatMoney(q.totalMinor, q.currency)}` : undefined,
      note: q?.status === "ACCEPTED" ? "Accepted: create the project" : q?.status === "SENT" ? `Expires ${fmtDate.format(q.validUntil)}` : e.status === "NEW" ? "New" : undefined,
      href: q?.status === "ACCEPTED" ? "/admin/projects" : "/admin/leads",
    });
  }
  for (const p of projects) {
    const col = projectColumn(p.status);
    if (!col) continue;
    cards.push({
      key: `p-${p.id}`, kind: "project", id: p.id, col, title: p.title, clientId: p.client.clientId, sub: `${p.code} · ${p.client.name}`, href: `/admin/projects/${p.code}`,
      value: p.quote ? formatMoney(p.quote.totalMinor, p.quote.currency) : undefined,
      note: p.status === "AWAITING_DEPOSIT" ? "Waiting on deposit" : p.dueDate ? `Due ${fmtDate.format(p.dueDate)}` : undefined,
    });
  }

  return (
    <div className="relative -mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6">
      <ol className="grid auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3" aria-label="Pipeline">
        {PIPELINE.map((col) => {
          const list = cards.filter((c) => c.col === col);
          return (
            <li key={col} className="flex min-w-0 flex-col gap-3 rounded-sm bg-midnight p-3" aria-labelledby={`col-${col}`}>
              <h2 id={`col-${col}`} className="flex items-baseline justify-between text-xs font-extrabold uppercase tracking-[0.14em] text-sky">
                {PIPELINE_LABEL[col]} <span className="text-muted">{list.length}</span>
              </h2>
              {list.length === 0 && <p className="text-xs text-muted">Empty</p>}
              <ul className="flex flex-col gap-2">
                {list.map((c) => {
                  const targets: string[] = c.kind === "project"
                    ? [...PIPELINE.filter((x) => x !== "LEAD" && x !== col), "CANCELLED"]
                    : [...(["LEAD", "QUOTED"] as const).filter((x) => x !== col), "CLOSED"];
                  return (
                    <li key={c.key} className="relative rounded-xs border border-line bg-navy p-3 text-sm">
                      {c.href ? <Link href={c.href} className="font-bold text-ice hover:underline">{c.title}</Link> : <p className="font-bold text-ice">{c.title}</p>}
                      <p className="text-xs text-muted [overflow-wrap:anywhere]">{c.sub}</p>
                      {c.clientId && <Link href={`/admin/clients/${c.clientId}`} className="font-mono text-xs text-sky hover:underline">{c.clientId}</Link>}
                      {c.value && <p className="text-xs text-mist">{c.value}</p>}
                      {c.note && <p className="text-xs font-semibold text-electric">{c.note}</p>}
                      <AdminForm action={moveCard} submit="Move" className="mt-2 flex-row flex-wrap items-center gap-2">
                        <input type="hidden" name="kind" value={c.kind} /><input type="hidden" name="id" value={c.id} />
                        <label className="sr-only" htmlFor={`to-${c.key}`}>Move {c.title} to</label>
                        <select id={`to-${c.key}`} name="to" className={sel} defaultValue={targets[0]}>
                          {targets.map((t) => <option key={t} value={t}>{t === "CANCELLED" ? "Cancelled" : t === "CLOSED" ? "Closed (lost)" : PIPELINE_LABEL[t as PipelineColumn]}</option>)}
                        </select>
                      </AdminForm>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function PipelinePage() {
  return (
    <Section tone="navy">
      <PageTitle title="Pipeline" intro={`Every lead and project by stage. Swipe sideways on a phone. Paid projects stay for ${PAID_DAYS} days.`} />
      <Suspense fallback={<Loading />}><Board /></Suspense>
    </Section>
  );
}
