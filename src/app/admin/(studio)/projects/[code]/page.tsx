import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/Field";
import { Section } from "@/components/ui/Section";
import { briefSectionsFor, type BriefAnswers } from "@/content/briefs";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { finalsUnlocked, invoiceTotals } from "@/lib/portal/billing";
import { STAGE_LABEL } from "@/lib/portal/data";
import { formatMoney } from "@/lib/money";
import { ACCEPT_ATTR, formatBytes } from "@/lib/storage/filetypes";
import { AdminForm } from "../../AdminForm";
import { ClientRef, Empty, fmtDate, fmtDateTime, isoDate, Loading, Panel, statusLabel, StatusBadge, TableWrap } from "../../ui";
import {
  deleteFileAction, draftBalanceAction, markReadAction, replyAction, saveInternalNotes,
  setRevisionAction, setStageAction, updateProjectAction, uploadDeliverablesAction,
} from "../actions";

const PROJECT_STATUSES = ["AWAITING_DEPOSIT", "DEPOSIT_PAID", "IN_PROGRESS", "REVISIONS", "DELIVERED", "PAID", "CANCELLED"].map((s) => ({ value: s, label: statusLabel(s) }));
const STAGE_STATUSES = ["PENDING", "ACTIVE", "DONE"].map((s) => ({ value: s, label: statusLabel(s) }));
const REVISION_STATUSES = ["REQUESTED", "IN_PROGRESS", "DONE"].map((s) => ({ value: s, label: statusLabel(s) }));
const KIND_LABEL = { REFERENCE: "Client reference", DELIVERABLE: "Proof", FINAL: "Final", PROOF_OF_PAYMENT: "Proof of payment" } as const;

async function ProjectAdmin({ params }: { params: PageProps<"/admin/projects/[code]">["params"] }) {
  await requireAdmin();
  const { code } = await params;
  const p = await db.project.findFirst({
    where: { code, deletedAt: null },
    include: {
      client: true,
      quote: { select: { number: true, totalMinor: true, currency: true } },
      stages: { orderBy: { position: "asc" } },
      files: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } },
      revisions: { where: { deletedAt: null }, orderBy: { number: "desc" } },
      invoices: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, include: { payments: { where: { deletedAt: null } } } },
      messages: { where: { deletedAt: null }, orderBy: { createdAt: "asc" }, include: { author: { select: { role: true, name: true } } } },
      review: true,
    },
  });
  if (!p) notFound();
  const unread = p.messages.filter((m) => m.author.role === "CLIENT" && !m.readAt).length;
  const unlocked = finalsUnlocked(p.status, p.invoices);
  const sections = briefSectionsFor(p.serviceSlugs);
  const answers = (p.brief ?? {}) as BriefAnswers;

  return (
    <>
      <div className="mb-8">
        <p className="eyebrow mb-2"><Link href="/admin/projects" className="hover:underline">Projects</Link></p>
        <p className="font-mono text-2xl font-bold tracking-wider text-sky">{p.code}</p>
        <h1 className="heading text-h1 text-ice">{p.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <StatusBadge status={p.status} /><ClientRef clientId={p.client.clientId} name={p.client.name} />
          {p.quote && <span className="text-sm text-muted">from quote <span className="font-mono text-sky">{p.quote.number}</span> ({formatMoney(p.quote.totalMinor, p.quote.currency)})</span>}
          <span className="text-sm text-muted">Finals {unlocked ? "unlocked" : "locked until paid"}</span>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Stages" intro="Marking a stage done starts the next one. The client sees this timeline in their portal.">
            <ol className="flex flex-col gap-3">
              {p.stages.map((s) => (
                <li key={s.id} className="rounded-xs border border-line/70 p-3">
                  <AdminForm action={setStageAction} submit="Save" className="gap-3">
                    <input type="hidden" name="projectId" value={p.id} /><input type="hidden" name="name" value={s.name} />
                    <div className="grid items-end gap-3 sm:grid-cols-[1fr_9rem_11rem]">
                      <p className="font-bold text-ice">{s.position + 1}. {STAGE_LABEL[s.name]} <span className="block text-xs font-normal text-muted">{s.completedAt ? `done ${fmtDate.format(s.completedAt)}` : s.startedAt ? `started ${fmtDate.format(s.startedAt)}` : ""}{s.dueDate && s.status !== "DONE" && s.dueDate < new Date() ? <span className="text-warning"> · overdue</span> : ""}</span></p>
                      <Select label="Status" name="status" defaultValue={s.status} options={STAGE_STATUSES} />
                      <Input label="Due" name="dueDate" type="date" defaultValue={isoDate(s.dueDate)} />
                    </div>
                  </AdminForm>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel title="Files">
            {p.files.length === 0 ? <Empty>No files yet.</Empty> : (
              <TableWrap>
                <thead><tr><th>File</th><th>Type</th><th>Size</th><th>Added</th><th>Client said</th><th><span className="sr-only">Remove</span></th></tr></thead>
                <tbody>
                  {p.files.map((f) => (
                    <tr key={f.id}>
                      <td className="[overflow-wrap:anywhere]"><a className="text-sky underline" href={`/admin/projects/${p.code}/files/${f.id}`}>{f.filename}</a></td>
                      <td>{KIND_LABEL[f.kind]}</td><td>{formatBytes(f.sizeBytes)}</td><td>{fmtDate.format(f.createdAt)}</td>
                      <td>{f.decision ? <StatusBadge status={f.decision === "APPROVED" ? "DONE" : "REVISIONS"} label={f.decision === "APPROVED" ? "Approved" : "Changes"} /> : f.kind === "DELIVERABLE" ? <span className="text-muted">waiting</span> : ""}</td>
                      <td><AdminForm action={deleteFileAction} submit="Remove"><input type="hidden" name="fileId" value={f.id} /></AdminForm></td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
            <AdminForm action={uploadDeliverablesAction} submit="Upload" resetOnSuccess className="mt-6 border-t border-line pt-5">
              <input type="hidden" name="projectId" value={p.id} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="These are" name="kind" options={[{ value: "DELIVERABLE", label: "Proofs for the client to approve" }, { value: "FINAL", label: "Final files (locked until paid)" }]} />
                <Input label="Files (up to 10, 20 MB each)" name="files" type="file" multiple required accept={ACCEPT_ATTR} />
              </div>
              <Checkbox name="notify" defaultChecked label="Email the client that there's something new" />
            </AdminForm>
          </Panel>

          <Panel title={`Messages${unread ? ` (${unread} unread)` : ""}`} action={unread > 0 ? <AdminForm action={markReadAction} submit="Mark read"><input type="hidden" name="projectId" value={p.id} /></AdminForm> : undefined}>
            {p.messages.length === 0 ? <Empty>No messages yet.</Empty> : (
              <ol className="mb-5 flex flex-col gap-3">
                {p.messages.map((m) => (
                  <li key={m.id} className={m.author.role === "ADMIN" ? "ml-6 rounded-sm bg-royal p-3" : "mr-6 rounded-sm border border-line p-3"}>
                    <p className="mb-1 text-xs text-muted">{m.author.role === "ADMIN" ? "Studio" : p.client.name} · {fmtDateTime.format(m.createdAt)}{m.author.role === "CLIENT" && !m.readAt && <span className="font-bold text-sky"> · new</span>}</p>
                    <p className="whitespace-pre-wrap text-mist">{m.body}</p>
                  </li>
                ))}
              </ol>
            )}
            <AdminForm action={replyAction} submit="Send to client" resetOnSuccess>
              <input type="hidden" name="projectId" value={p.id} />
              <Textarea label="Reply" name="body" rows={3} required hint="The client sees it in their portal and gets an email." />
            </AdminForm>
          </Panel>

          <Panel title="Brief">
            {!p.briefSubmittedAt ? <Empty>The client hasn&apos;t sent the brief yet.</Empty> : (
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {sections.flatMap((s) => s.questions.filter((q) => answers[s.key]?.[q.id]).map((q) => (
                  <div key={`${s.key}.${q.id}`} className="min-w-0">
                    <dt className="text-xs font-bold uppercase tracking-wider text-muted">{q.label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap text-mist [overflow-wrap:anywhere]">{answers[s.key][q.id]}</dd>
                  </div>
                )))}
              </dl>
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Project">
            <AdminForm action={updateProjectAction}>
              <input type="hidden" name="id" value={p.id} />
              <Input label="Title" name="title" required defaultValue={p.title} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Status" name="status" defaultValue={p.status} options={PROJECT_STATUSES} />
                <Input label="Deadline" name="dueDate" type="date" defaultValue={isoDate(p.dueDate)} />
                <Input label="Revision rounds included" name="revisionLimit" inputMode="numeric" defaultValue={String(p.revisionLimit)} />
                <p className="self-end pb-3 text-sm text-muted">Used: {p.revisionsUsed}</p>
              </div>
            </AdminForm>
          </Panel>

          <Panel title="Internal notes" intro="Studio only. Never shown to the client.">
            <AdminForm action={saveInternalNotes} submit="Save notes">
              <input type="hidden" name="id" value={p.id} />
              <Textarea label="Notes" name="internalNotes" rows={6} defaultValue={p.internalNotes ?? ""} />
            </AdminForm>
          </Panel>

          <Panel title="Revisions">
            {p.revisions.length === 0 ? <Empty>No revision requests.</Empty> : (
              <ul className="flex flex-col gap-3">
                {p.revisions.map((r) => (
                  <li key={r.id} className="border-b border-line/60 pb-3 last:border-0">
                    <p className="text-sm text-ice">Round {r.number}{r.isPaidExtra && <span className="text-warning"> · extra (billable)</span>} <span className="text-muted">· {fmtDate.format(r.createdAt)}</span></p>
                    <p className="mb-2 whitespace-pre-wrap text-sm text-mist">{r.notes}</p>
                    <AdminForm action={setRevisionAction} submit="Save" className="flex-row flex-wrap items-end">
                      <input type="hidden" name="revisionId" value={r.id} />
                      <Select label="Status" name="status" defaultValue={r.status} options={REVISION_STATUSES} />
                    </AdminForm>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Invoices" action={<Link href={`/admin/invoices?q=${p.code}`} className="text-sm text-sky underline">Manage</Link>}>
            {p.invoices.length === 0 ? <Empty>None yet.</Empty> : (
              <ul className="mb-4 flex flex-col gap-2 text-sm">
                {p.invoices.map((i) => {
                  const t = invoiceTotals(i);
                  return <li key={i.id} className="flex flex-wrap items-center gap-x-3"><span className="font-mono text-sky">{i.number}</span><span>{i.type.toLowerCase()}</span><span>{formatMoney(t.total, i.currency)}</span><StatusBadge status={i.status} />{t.due > 0 && i.status !== "DRAFT" && i.status !== "VOID" && <span className="text-warning">{formatMoney(t.due, i.currency)} due</span>}</li>;
                })}
              </ul>
            )}
            {p.quote && !p.invoices.some((i) => i.type === "BALANCE" && i.status !== "VOID") && (
              <AdminForm action={draftBalanceAction} submit="Draft balance invoice"><input type="hidden" name="projectId" value={p.id} /></AdminForm>
            )}
          </Panel>

          {p.review && (
            <Panel title="Client review">
              <p className="text-sky">{"★".repeat(p.review.rating)}<span className="text-line">{"★".repeat(5 - p.review.rating)}</span></p>
              {p.review.body && <p className="mt-2 text-mist">“{p.review.body}”</p>}
              <p className="mt-2 text-sm text-muted">{p.review.approvedForPublicAt ? <>May be published · <Link href="/admin/testimonials" className="text-sky underline">Testimonials</Link></> : "Private: the client didn't agree to publishing."}</p>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

export default function AdminProjectPage(props: PageProps<"/admin/projects/[code]">) {
  return (
    <Section tone="navy">
      <Suspense fallback={<Loading />}><ProjectAdmin params={props.params} /></Suspense>
    </Section>
  );
}
