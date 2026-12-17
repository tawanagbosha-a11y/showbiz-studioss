import Link from "next/link";
import { Suspense } from "react";
import { Checkbox, Input, Select } from "@/components/ui/Field";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { AUTOMATIONS, loadAutomation, type AutomationKey } from "@/lib/automation/config";
import { JOB_LABEL } from "@/lib/automation/handlers";
import { AdminForm } from "../AdminForm";
import { Empty, fmtDateTime, Loading, PageTitle, Panel, Stat, StatusBadge, TableWrap } from "../ui";
import { cancelJobAction, retryJobAction, runNowAction, saveAutomation, whatsappAction } from "./actions";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }));

/** Short, readable hint of what a job is about, from its dedupe key. */
const subject = (key: string) => key.split(":").slice(1).join(" · ").slice(0, 60);

function JobRows({ jobs, actions }: { jobs: Awaited<ReturnType<typeof loadJobs>>["upcoming"]; actions: "upcoming" | "failed" | "done" }) {
  return (
    <TableWrap>
      <thead><tr><th>When</th><th>Job</th><th>Status</th><th>{actions === "done" ? "Result" : actions === "failed" ? "Error" : ""}</th>{actions !== "done" && <th><span className="sr-only">Actions</span></th>}</tr></thead>
      <tbody>
        {jobs.map((j) => (
          <tr key={j.id}>
            <td className="whitespace-nowrap">{fmtDateTime.format(actions === "done" ? j.doneAt ?? j.updatedAt : j.runAt)}</td>
            <td><span className="text-ice">{JOB_LABEL[j.type] ?? j.type}</span><br /><span className="text-xs text-muted">{subject(j.dedupeKey)}</span></td>
            <td><StatusBadge status={j.status} />{j.attempts > 1 && <span className="ml-2 text-xs text-muted">try {j.attempts}</span>}</td>
            <td className="max-w-[18rem] break-words text-xs text-muted">{actions === "failed" ? j.lastError : actions === "done" ? j.result : ""}</td>
            {actions !== "done" && (
              <td>
                <div className="flex flex-wrap gap-2">
                  {actions === "failed" && <AdminForm action={retryJobAction} submit="Retry"><input type="hidden" name="id" value={j.id} /></AdminForm>}
                  <AdminForm action={cancelJobAction} submit="Cancel"><input type="hidden" name="id" value={j.id} /></AdminForm>
                </div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

async function loadJobs() {
  const [upcoming, failed, done, counts, whatsapp] = await Promise.all([
    db.job.findMany({ where: { status: { in: ["PENDING", "RUNNING"] } }, orderBy: { runAt: "asc" }, take: 30 }),
    db.job.findMany({ where: { status: "FAILED" }, orderBy: { updatedAt: "desc" }, take: 30 }),
    db.job.findMany({ where: { status: { in: ["DONE", "SKIPPED", "CANCELLED"] } }, orderBy: { updatedAt: "desc" }, take: 25 }),
    db.job.groupBy({ by: ["status"], _count: true }),
    db.whatsAppMessage.findMany({ where: { status: "SUGGESTED" }, orderBy: { createdAt: "desc" }, take: 30 }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  return { upcoming, failed, done, whatsapp, pending: count("PENDING") + count("RUNNING"), failedCount: count("FAILED"), doneCount: count("DONE") };
}

async function Automation() {
  await requireAdmin();
  const [cfg, j] = await Promise.all([loadAutomation(db), loadJobs()]);

  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Waiting" value={j.pending} sub="queued for later" />
        <Stat label="Failed" value={j.failedCount} sub="after 5 tries" tone={j.failedCount ? "warning" : "ice"} />
        <Stat label="Done" value={j.doneCount} sub="all time" />
        <Stat label="WhatsApp to send" value={j.whatsapp.length} sub="one tap each" tone={j.whatsapp.length ? "sky" : "ice"} />
      </div>

      <Panel
        title="WhatsApp to send"
        intro="Prefilled messages for clients. Tap Open to send it from your WhatsApp, then mark it sent. (Sending automatically needs the paid WhatsApp Business API: off until you say yes.)"
      >
        {j.whatsapp.length === 0 ? <Empty>Nothing waiting.</Empty> : (
          <ul className="grid gap-4">
            {j.whatsapp.map((w) => (
              <li key={w.id} className="rounded-sm border border-line p-4">
                <p className="text-sm font-bold text-sky">{w.label} <span className="font-normal text-muted">· {w.to} · {fmtDateTime.format(w.createdAt)}</span></p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-mist">{w.body}</p>
                <div className="mt-3 flex flex-wrap items-start gap-3">
                  {w.link && <a href={w.link} target="_blank" rel="noopener noreferrer" className="rounded-sm bg-electric px-4 py-2 text-sm font-bold text-ice">Open WhatsApp</a>}
                  <AdminForm action={whatsappAction} submit="Mark sent"><input type="hidden" name="id" value={w.id} /><input type="hidden" name="to" value="SENT" /></AdminForm>
                  <AdminForm action={whatsappAction} submit="Dismiss"><input type="hidden" name="id" value={w.id} /><input type="hidden" name="to" value="DISMISSED" /></AdminForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="grid gap-6 xl:grid-cols-2">
        <Panel title="What runs automatically" intro={<>Untick to stop one (jobs already queued for it are skipped too). The words in each email are on the <Link href="/admin/settings" className="text-sky underline">Settings</Link> page.</>}>
          <AdminForm action={saveAutomation}>
            <fieldset className="grid gap-3">
              <legend className="sr-only">Automations</legend>
              {(Object.keys(AUTOMATIONS) as AutomationKey[]).map((k) => (
                <Checkbox key={k} name={`on.${k}`} defaultChecked={cfg.on(k)} label={AUTOMATIONS[k]} />
              ))}
            </fieldset>
            <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
              <Input label="Quote reminders (days after sending)" name="quoteReminderDays" defaultValue={cfg.quoteReminderDays.join(", ")}
                hint="e.g. 2, 5. A reminder after the quote has expired is skipped." />
              <Input label="Overdue reminders (days after due date)" name="invoiceReminderDays" defaultValue={cfg.invoiceReminderDays.join(", ")}
                hint="Up to 3: friendly, firmer, final." />
              <Input label="Ask for a review (days after delivery)" name="reviewDelayDays" type="number" min={0} max={60} defaultValue={cfg.reviewDelayDays} />
              <div className="grid grid-cols-2 gap-3">
                <Select label="Digest day" name="digestWeekday" defaultValue={String(cfg.digestWeekday)} options={WEEKDAYS.map((d, i) => ({ value: String(i), label: d }))} />
                <Select label="Time (Harare)" name="digestHour" defaultValue={String(cfg.digestHour)} options={HOURS} />
              </div>
            </div>
          </AdminForm>
        </Panel>

        <Panel title="Run the queue now" intro="Jobs normally run by themselves: instant ones right after the click that caused them, timed ones (reminders, digest) whenever the scheduler calls in. Use this to push everything that's due through now.">
          <AdminForm action={runNowAction} submit="Run due jobs now"><span className="sr-only">Run all due jobs</span></AdminForm>
          <p className="mt-4 text-sm text-muted">Timed jobs need a scheduler hitting <code className="text-sky">/api/cron/jobs</code> every few minutes, or <code className="text-sky">npm run jobs:work</code> on the server. See the README.</p>
        </Panel>
      </div>

      <Panel title="Failed" intro="Tried 5 times, with waits of 1, 5, 30 and 120 minutes. Fix the cause (often email settings), then Retry.">
        {j.failed.length === 0 ? <Empty>No failures.</Empty> : <JobRows jobs={j.failed} actions="failed" />}
      </Panel>
      <Panel title="Coming up">
        {j.upcoming.length === 0 ? <Empty>Nothing queued.</Empty> : <JobRows jobs={j.upcoming} actions="upcoming" />}
      </Panel>
      <Panel title="Recently finished" intro="Skipped means there was nothing to do by then (e.g. the quote was already accepted).">
        {j.done.length === 0 ? <Empty>Nothing yet.</Empty> : <JobRows jobs={j.done} actions="done" />}
      </Panel>
    </div>
  );
}

export default function AutomationPage() {
  return (
    <Section tone="navy">
      <PageTitle title="Automation" intro="Auto-replies, reminders, invoices and updates that run by themselves. Every job runs once, is logged here, and retries if something fails." />
      <Suspense fallback={<Loading />}><Automation /></Suspense>
    </Section>
  );
}
