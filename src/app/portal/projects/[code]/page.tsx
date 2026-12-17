import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Stamp";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { briefSectionsFor, type BriefAnswers } from "@/content/briefs";
import { cn } from "@/lib/cn";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { requireClient } from "@/lib/portal/auth";
import { getProject, markStudioMessagesRead, STAGE_LABEL, STAGES } from "@/lib/portal/data";
import { ACCEPT_ATTR, ALLOWED_LABEL, formatBytes, isInlineImage } from "@/lib/storage/filetypes";
import { PortalFrame } from "../../PortalFrame";
import { BriefForm, MessageForm, ProofDecision, ReviewForm, UploadForm } from "../../ProjectForms";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

type FileRow = { id: string; filename: string; mimeType: string; sizeBytes: number; createdAt: Date; decision: string | null };

function FileTile({ code, f, locked, children }: { code: string; f: FileRow; locked?: boolean; children?: React.ReactNode }) {
  const href = `/portal/projects/${code}/files/${f.id}`;
  return (
    <li className="flex flex-col gap-3 rounded-sm border border-line bg-midnight p-4">
      <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-xs bg-abyss">
        {!locked && isInlineImage(f.mimeType) ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, auth-checked file; not for the image optimiser
          <img src={`${href}?inline=1`} alt={f.filename} loading="lazy" className="h-full w-full object-contain" />
        ) : (
          <span className="font-mono text-xs uppercase tracking-widest text-muted">{locked ? "🔒 Locked" : f.filename.split(".").pop()}</span>
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ice" title={f.filename}>{f.filename}</p>
        <p className="text-xs text-muted">{formatBytes(f.sizeBytes)} · {date.format(f.createdAt)}</p>
      </div>
      {locked ? (
        <p className="text-xs text-muted">Unlocks when the final payment clears.</p>
      ) : (
        <a href={href} className="text-sm font-semibold text-sky underline" download>Download</a>
      )}
      {children}
    </li>
  );
}

async function ProjectView({ params }: { params: PageProps<"/portal/projects/[code]">["params"] }) {
  const { code } = await params;
  const { client } = await requireClient();
  const p = await getProject(db, client.id, code);
  if (!p) notFound();
  await markStudioMessagesRead(db, client.id, p.id);

  const at = STAGES.indexOf(p.stage);
  const proofs = p.files.filter((f) => f.kind === "DELIVERABLE");
  const finals = p.files.filter((f) => f.kind === "FINAL");
  const refs = p.files.filter((f) => f.kind === "REFERENCE");
  const revisionsLeft = Math.max(0, p.revisionLimit - p.revisionsUsed);
  const delivered = p.status === "DELIVERED" || p.status === "PAID";
  const due = Object.entries(p.due);
  const sections = briefSectionsFor(p.serviceSlugs);
  const answers = (p.brief ?? {}) as BriefAnswers;

  return (
    <PortalFrame clientId={client.clientId} active="project">
      <Link href="/portal" className="mb-6 inline-block text-sm text-sky underline">← All projects</Link>
      <header className="mb-10 flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-bold tracking-widest text-sky">{p.code}</span>
          <Badge tone="sky">{STAGE_LABEL[p.stage]}</Badge>
          {p.quote && <Link href={`/quote/${p.quote.publicToken}`} className="text-xs text-muted underline">Quote {p.quote.number}</Link>}
        </div>
        <h1 className="heading text-h1 text-ice">{p.title}</h1>
        <p className="text-muted">
          Revisions used: <strong className="text-ice">{p.revisionsUsed} of {p.revisionLimit}</strong>
          {p.dueDate && <> · Due {date.format(p.dueDate)}</>}
          {due.length > 0 && <> · Balance due <strong className="text-ice">{due.map(([c, v]) => formatMoney(v, c)).join(" + ")}</strong></>}
        </p>
      </header>

      {/* Stage tracker */}
      <section aria-labelledby="stages-h" className="mb-14">
        <h2 id="stages-h" className="sr-only">Stages</h2>
        <ol className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {STAGES.map((s, i) => {
            const row = p.stages.find((x) => x.name === s);
            const state = i < at ? "done" : i === at ? "now" : "next";
            return (
              <li key={s} aria-current={state === "now" ? "step" : undefined}
                className={cn("flex flex-col gap-2 rounded-sm border p-3", state === "now" ? "border-electric bg-royal/40" : "border-line bg-midnight")}>
                <span className={cn("h-1.5 rounded-stamp", state === "done" ? "bg-sky" : state === "now" ? "bg-electric" : "bg-line")} />
                <span className={cn("text-sm font-bold", state === "next" ? "text-muted" : "text-ice")}>{i + 1}. {STAGE_LABEL[s]}</span>
                <span className="text-xs text-muted">
                  {state === "done" ? (row?.completedAt ? `Done ${date.format(row.completedAt)}` : "Done") : state === "now" ? "In progress" : row?.dueDate ? `By ${date.format(row.dueDate)}` : "Coming up"}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Brief */}
      <section id="brief" aria-labelledby="brief-h" className="mb-14 scroll-mt-28">
        <h2 id="brief-h" className="heading mb-6 text-h2 text-sky">Brief</h2>
        {p.briefSubmittedAt ? (
          <div className="rounded-sm border border-line bg-midnight p-6">
            <p className="mb-5 text-sm text-muted">Sent {date.format(p.briefSubmittedAt)}. Need to change something? Send us a message below.</p>
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
              {sections.flatMap((s) => s.questions.filter((q) => answers[s.key]?.[q.id]).map((q) => (
                <div key={`${s.key}.${q.id}`}>
                  <dt className="text-xs font-bold uppercase tracking-wider text-muted">{q.label}</dt>
                  <dd className="mt-1 whitespace-pre-wrap text-mist">
                    {q.type === "color"
                      ? <span className="inline-flex items-center gap-2"><span className="inline-block h-4 w-4 rounded-full border border-line" style={{ background: answers[s.key][q.id] }} />{answers[s.key][q.id]}</span>
                      : answers[s.key][q.id]}
                  </dd>
                </div>
              )))}
            </dl>
          </div>
        ) : p.status === "AWAITING_DEPOSIT" ? (
          <div className="rounded-sm border border-line bg-midnight p-6">
            <p className="text-mist">The brief opens as soon as your deposit is paid. We&apos;ll email you the moment it&apos;s ready.</p>
            <Link href="/portal/billing" className="mt-4 inline-block font-bold text-sky underline underline-offset-4">See my invoices</Link>
          </div>
        ) : (
          <BriefForm code={p.code} sections={sections} answers={answers} />
        )}
      </section>

      {/* Files */}
      <section id="files" aria-labelledby="files-h" className="mb-14 scroll-mt-28">
        <h2 id="files-h" className="heading mb-6 text-h2 text-sky">Files</h2>

        <h3 className="heading mb-4 text-h3 text-electric">Designs for your review</h3>
        {proofs.length === 0 ? <p className="mb-10 text-muted">Your first designs will appear here for you to approve or comment on.</p> : (
          <ul className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {proofs.map((f) => (
              <FileTile key={f.id} code={p.code} f={f}>
                <ProofDecision fileId={f.id} decision={f.decision} revisionsLeft={revisionsLeft} />
              </FileTile>
            ))}
          </ul>
        )}

        <h3 className="heading mb-4 text-h3 text-electric">Final files</h3>
        {finals.length === 0 ? <p className="mb-10 text-muted">Print-ready and full-resolution files arrive here at the end.</p> : (
          <>
            {!p.unlocked && <p className="mb-4 rounded-sm border border-line bg-royal/30 p-4 text-sm text-mist">Your final files are ready. They unlock as soon as the final payment clears. <Link href="/portal/billing" className="text-sky underline">See invoices</Link></p>}
            <ul className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{finals.map((f) => <FileTile key={f.id} code={p.code} f={f} locked={!p.unlocked} />)}</ul>
          </>
        )}

        <h3 className="heading mb-4 text-h3 text-electric">Your references</h3>
        {refs.length > 0 && <ul className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{refs.map((f) => <FileTile key={f.id} code={p.code} f={f} />)}</ul>}
        <UploadForm code={p.code} accept={ACCEPT_ATTR} allowed={ALLOWED_LABEL} />
      </section>

      {/* Revisions */}
      {p.revisions.length > 0 && (
        <section aria-labelledby="rev-h" className="mb-14">
          <h2 id="rev-h" className="heading mb-6 text-h2 text-sky">Revisions</h2>
          <ul className="flex flex-col gap-3">
            {p.revisions.map((r) => (
              <li key={r.id} className="rounded-sm border border-line bg-midnight p-4">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="font-bold text-ice">Round {r.number}</span>
                  <Badge tone="sky">{r.status === "REQUESTED" ? "Requested" : r.status === "IN_PROGRESS" ? "In progress" : "Done"}</Badge>
                  {r.isPaidExtra && <Badge tone="placeholder">Extra (charged)</Badge>}
                  <span className="text-xs text-muted">{date.format(r.createdAt)}</span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-muted">{r.notes}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Messages */}
      <section id="messages" aria-labelledby="msg-h" className="mb-14 scroll-mt-28">
        <h2 id="msg-h" className="heading mb-6 text-h2 text-sky">Messages</h2>
        {p.messages.length === 0 && <p className="mb-6 text-muted">Questions, feedback, links to big files: send them here. We get an email straight away.</p>}
        <ul className="mb-8 flex flex-col gap-4">
          {p.messages.map((m) => (
            <li key={m.id} className="rounded-sm border border-line bg-midnight p-5">
              <Msg author={m.author.role === "ADMIN" ? "Showbiz Studios" : "You"} studio={m.author.role === "ADMIN"} at={m.createdAt} body={m.body} />
              {m.replies.length > 0 && (
                <ul className="mt-4 flex flex-col gap-3 border-l-2 border-line pl-4">
                  {m.replies.map((r) => <li key={r.id}><Msg author={r.author.role === "ADMIN" ? "Showbiz Studios" : "You"} studio={r.author.role === "ADMIN"} at={r.createdAt} body={r.body} /></li>)}
                </ul>
              )}
              <div className="mt-3"><MessageForm code={p.code} parentId={m.id} compact /></div>
            </li>
          ))}
        </ul>
        <MessageForm code={p.code} />
      </section>

      {/* Review */}
      {delivered && (
        <section id="review" aria-labelledby="review-h" className="mb-4 scroll-mt-28">
          <h2 id="review-h" className="heading mb-6 text-h2 text-sky">Your review</h2>
          {p.review ? (
            <p className="text-muted">You gave us {p.review.rating}/5. Thank you!{p.review.approvedForPublicAt ? " You've allowed us to share it." : ""}</p>
          ) : (
            <div className="max-w-xl"><ReviewForm code={p.code} /></div>
          )}
        </section>
      )}

      <div className="mt-10"><Button href="/portal/new" variant="secondary">Start another project</Button></div>
    </PortalFrame>
  );
}

function Msg({ author, studio, at, body }: { author: string; studio: boolean; at: Date; body: string }) {
  return (
    <div>
      <p className="mb-1 text-xs"><span className={cn("font-bold", studio ? "text-electric" : "text-sky")}>{author}</span> <span className="text-muted">· {dateTime.format(at)}</span></p>
      <p className="whitespace-pre-wrap text-mist [overflow-wrap:anywhere]">{body}</p>
    </div>
  );
}

export default function ProjectPage(props: PageProps<"/portal/projects/[code]">) {
  return (
    <Suspense fallback={<Section tone="navy"><p className="text-muted">Loading project…</p></Section>}>
      <ProjectView params={props.params} />
    </Suspense>
  );
}
