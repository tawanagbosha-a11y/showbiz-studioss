"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import {
  decideOnProofAction, postMessageAction, requestProjectAction, saveBriefAction, submitReviewAction, uploadReferencesAction, type ActionState,
} from "@/app/actions/project";
import type { KeyedSection } from "@/content/briefs";
import { Button } from "@/components/ui/Button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/Field";
import { Badge } from "@/components/ui/Stamp";
import { cn } from "@/lib/cn";

const idle: ActionState = { status: "idle" };

function Note({ state }: { state: ActionState }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (state.status !== "idle") ref.current?.focus(); }, [state]);
  if (state.status === "idle") return null;
  return (
    <p ref={ref} tabIndex={-1} role={state.status === "error" ? "alert" : "status"}
      className={cn("text-sm font-semibold", state.status === "error" ? "text-danger" : "text-sky")}>
      {state.message}
    </p>
  );
}

// ---------- Brief ----------

export function BriefForm({ code, sections, answers }: { code: string; sections: KeyedSection[]; answers: Record<string, Record<string, string>> }) {
  const [state, action, pending] = useActionState(saveBriefAction, idle);
  return (
    <form action={action} className="flex flex-col gap-8">
      <input type="hidden" name="code" value={code} />
      {sections.map((s) => (
        <fieldset key={s.key} className="grid gap-5 sm:grid-cols-2">
          <legend className="heading mb-4 text-h3 text-sky">{s.title}</legend>
          {s.questions.map((q) => {
            const name = `q__${s.key}__${q.id}`;
            const value = answers[s.key]?.[q.id] ?? "";
            const label = q.required ? `${q.label} *` : q.label;
            if (q.type === "textarea") return <Textarea key={name} label={label} name={name} hint={q.hint} defaultValue={value} className="sm:col-span-2" rows={3} />;
            if (q.type === "select") return <Select key={name} label={label} name={name} hint={q.hint} defaultValue={value} options={[{ value: "", label: "Choose…" }, ...q.options!.map((o) => ({ value: o, label: o }))]} />;
            if (q.type === "color") return <ColorField key={name} label={label} name={name} initial={value} />;
            return <Input key={name} label={label} name={name} hint={q.hint} defaultValue={value} />;
          })}
        </fieldset>
      ))}
      <p className="text-sm text-muted">* needed before sending. Upload logos and reference images in the Files section.</p>
      <Note state={state} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="intent" value="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Send brief"}</Button>
        <Button type="submit" name="intent" value="draft" variant="secondary" disabled={pending}>Save draft</Button>
      </div>
    </form>
  );
}

/** A colour is only saved once the client actually picks one (a colour input always has *some* value). */
function ColorField({ label, name, initial }: { label: string; name: string; initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <label className="flex flex-col gap-2 text-sm font-semibold text-mist">
      {label}
      <span className="flex items-center gap-3">
        <input type="color" value={value || "#3d7bff"} onChange={(e) => setValue(e.target.value)}
          className="h-12 w-20 cursor-pointer rounded-xs border-2 border-line bg-navy" />
        {value && <input type="hidden" name={name} value={value} />}
        <span className="text-xs font-normal text-muted">
          {value ? <>{value} · <button type="button" className="underline" onClick={() => setValue("")}>clear</button></> : "Not chosen. Tap to pick; exact Pantone/HEX codes can go in a message."}
        </span>
      </span>
    </label>
  );
}

// ---------- Approve / request changes on a design ----------

// Always rendered (decided or not), so the confirmation survives the page refresh after answering.
export function ProofDecision({ fileId, revisionsLeft, decision }: { fileId: string; revisionsLeft: number; decision: string | null }) {
  const [state, action, pending] = useActionState(decideOnProofAction, idle);
  const [mode, setMode] = useState<"choose" | "changes">("choose");
  if (decision || state.status === "ok") {
    return (
      <div className="flex flex-col gap-2">
        {decision === "APPROVED" && <Badge tone="ice">Approved</Badge>}
        {decision === "CHANGES_REQUESTED" && <Badge tone="sky">Changes requested</Badge>}
        <Note state={state} />
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="fileId" value={fileId} />
      {mode === "changes" && (
        <>
          <Textarea label="What should we change?" name="notes" required rows={3} hint="Be specific: e.g. 'make the sponsor logo bigger, swap navy for royal blue'." />
          <p className="text-xs text-muted">
            {revisionsLeft > 0 ? `You have ${revisionsLeft} revision round${revisionsLeft > 1 ? "s" : ""} left in your quote.` : "You've used the revision rounds in your quote, so this one is charged as an extra revision. We'll confirm the price first."}
          </p>
        </>
      )}
      <Note state={state} />
      <div className="flex flex-wrap gap-2">
        {mode === "choose" ? (
          <>
            <Button type="submit" name="decision" value="APPROVED" size="sm" disabled={pending}>Approve</Button>
            <Button size="sm" variant="secondary" onClick={() => setMode("changes")}>Request changes</Button>
          </>
        ) : (
          <>
            <Button type="submit" name="decision" value="CHANGES_REQUESTED" size="sm" disabled={pending}>{pending ? "Sending…" : "Send changes"}</Button>
            <Button size="sm" variant="ghost" onClick={() => setMode("choose")}>Cancel</Button>
          </>
        )}
      </div>
    </form>
  );
}

// ---------- Upload references ----------

export function UploadForm({ code, accept, allowed }: { code: string; accept: string; allowed: string }) {
  const [state, action, pending] = useActionState(uploadReferencesAction, idle);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.status === "ok") formRef.current?.reset(); }, [state]);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3 rounded-sm border-2 border-dashed border-line p-5">
      <input type="hidden" name="code" value={code} />
      <label className="flex flex-col gap-2 text-sm font-semibold text-mist">
        Upload logos, photos or references
        <input type="file" name="files" multiple accept={accept} required
          className="w-full min-w-0 max-w-full text-sm text-muted file:mr-4 file:rounded-xs file:border-0 file:bg-electric file:px-4 file:py-2 file:font-bold file:text-midnight" />
      </label>
      <p className="text-xs text-muted">Up to 10 files, 20 MB each. {allowed}. Bigger files? Paste a Google Drive or WeTransfer link in a message.</p>
      <Note state={state} />
      <div><Button type="submit" size="sm" disabled={pending}>{pending ? "Uploading…" : "Upload"}</Button></div>
    </form>
  );
}

// ---------- Messages ----------

export function MessageForm({ code, parentId, compact }: { code: string; parentId?: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(postMessageAction, idle);
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(!compact);
  useEffect(() => { if (state.status === "ok") formRef.current?.reset(); }, [state]);
  if (!open) return <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Reply</Button>;
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="code" value={code} />
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <Textarea label={parentId ? "Your reply" : "New message"} name="body" required rows={compact ? 2 : 3} maxLength={5000} />
      <Note state={state} />
      <div><Button type="submit" size="sm" disabled={pending}>{pending ? "Sending…" : "Send"}</Button></div>
    </form>
  );
}

// ---------- Review ----------

export function ReviewForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState(submitReviewAction, idle);
  const [rating, setRating] = useState(0);
  if (state.status === "ok") return <Note state={state} />;
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="code" value={code} />
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-mist">How did we do?</legend>
        <div className="flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" name="rating" value={n} className="peer sr-only" onChange={() => setRating(n)} required />
              <span aria-hidden className={cn("block px-1 text-4xl transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-electric", n <= rating ? "text-electric" : "text-line")}>★</span>
              <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Textarea label="A few words about working with us" name="body" rows={3} maxLength={2000} />
      <Input label="How should we credit you?" name="displayName" hint="e.g. 'Coach, Harare Hockey Club' or leave blank" maxLength={120} />
      <Checkbox name="publish" label="Showbiz Studios may show this review on its website and social media." />
      <Note state={state} />
      <div><Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send review"}</Button></div>
    </form>
  );
}

// ---------- Request a new project ----------

export function NewProjectForm({ services }: { services: { slug: string; name: string }[] }) {
  const [state, action, pending] = useActionState(requestProjectAction, idle);
  if (state.status === "ok") {
    return (
      <div className="rounded-sm border-2 border-electric bg-royal/50 p-6">
        <Note state={state} />
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-mist">What do you need?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {services.map((s) => <Checkbox key={s.slug} name="services" value={s.slug} label={s.name} />)}
        </div>
      </fieldset>
      <Textarea label="Tell us about it" name="message" required minLength={10} rows={4} hint="e.g. 'New away kit for next season, same sponsors, want something bolder.'" />
      <Select label="When do you need it?" name="timeline" options={[
        { value: "", label: "Choose…" }, { value: "ASAP", label: "As soon as possible" }, { value: "2-4 weeks", label: "In 2–4 weeks" },
        { value: "1-2 months", label: "In 1–2 months" }, { value: "Flexible", label: "Flexible" },
      ]} />
      <Note state={state} />
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Sending…" : "Send request"}</Button></div>
    </form>
  );
}
