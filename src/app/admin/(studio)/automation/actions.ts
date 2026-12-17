"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { AdminError, adminAction, type AdminResult } from "@/lib/admin/action";
import { AUTOMATIONS, automationSchema, type AutomationKey } from "@/lib/automation/config";
import { cancelJob, retryJob } from "@/lib/automation/queue";
import { tick } from "@/lib/automation/tick";

const id = z.string().min(1).max(64);

/** "2, 5" → [2, 5] */
const dayList = (label: string, max: number, maxItems: number) =>
  z.string().trim().transform((s, ctx) => {
    const parts = s ? s.split(/[\s,]+/).filter(Boolean) : [];
    const nums = parts.map(Number);
    if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > max)) {
      ctx.addIssue({ code: "custom", message: `${label}: whole days from 0 to ${max}, separated by commas.` });
      return z.NEVER;
    }
    if (nums.length > maxItems) {
      ctx.addIssue({ code: "custom", message: `${label}: at most ${maxItems} reminders.` });
      return z.NEVER;
    }
    return [...new Set(nums)].sort((a, b) => a - b);
  });

export async function saveAutomation(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("automation.updated", "setting", async () => {
    const enabled = Object.fromEntries((Object.keys(AUTOMATIONS) as AutomationKey[]).map((k) => [k, f.get(`on.${k}`) === "on"]));
    const d = automationSchema.parse({
      enabled,
      quoteReminderDays: dayList("Quote reminders", 60, 5).parse(f.get("quoteReminderDays") ?? ""),
      invoiceReminderDays: dayList("Invoice reminders", 90, 3).parse(f.get("invoiceReminderDays") ?? ""),
      reviewDelayDays: f.get("reviewDelayDays"),
      digestWeekday: f.get("digestWeekday"),
      digestHour: f.get("digestHour"),
    });
    const before = await db.setting.findUnique({ where: { key: "automation" } });
    await db.setting.upsert({ where: { key: "automation" }, create: { key: "automation", value: d }, update: { value: d } });
    // New digest day/time: drop the queued one; the next sweep queues it at the new time
    const prev = automationSchema.safeParse(before?.value ?? {});
    if (!prev.success || prev.data.digestWeekday !== d.digestWeekday || prev.data.digestHour !== d.digestHour) {
      await db.job.updateMany({ where: { type: "digest.weekly", status: "PENDING" }, data: { status: "CANCELLED", doneAt: new Date() } });
    }
    const off = Object.entries(enabled).filter(([, v]) => !v).map(([k]) => k);
    return {
      id: "automation",
      message: "Saved. New timings apply to quotes and invoices sent from now on.",
      meta: { off, quoteReminderDays: d.quoteReminderDays, invoiceReminderDays: d.invoiceReminderDays },
    };
  });
}

export async function runNowAction(): Promise<AdminResult> {
  return adminAction("automation.run_now", "job", async () => {
    const r = await tick(db, { limit: 50 });
    const bits = [
      `${r.ran} job${r.ran === 1 ? "" : "s"} run`,
      r.failed ? `${r.failed} failed` : "",
      r.retried ? `${r.retried} will retry` : "",
      r.quotesExpired ? `${r.quotesExpired} quote${r.quotesExpired === 1 ? "" : "s"} expired` : "",
      r.invoicesOverdue ? `${r.invoicesOverdue} invoice${r.invoicesOverdue === 1 ? "" : "s"} now overdue` : "",
    ].filter(Boolean);
    return { id: "tick", message: `Done: ${bits.join(", ")}.`, meta: r };
  });
}

export async function retryJobAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("job.retried", "job", async () => {
    const jid = id.parse(f.get("id"));
    const j = await db.job.findUnique({ where: { id: jid } });
    if (!j) throw new AdminError("Job not found.");
    if (j.status === "RUNNING" || j.status === "PENDING") throw new AdminError("That job is already queued.");
    await retryJob(db, jid);
    return { id: jid, message: "Queued again. It runs in a few seconds.", meta: { type: j.type, key: j.dedupeKey } };
  });
}

export async function cancelJobAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("job.cancelled", "job", async () => {
    const jid = id.parse(f.get("id"));
    if (!(await cancelJob(db, jid))) throw new AdminError("Only waiting or failed jobs can be cancelled.");
    return { id: jid, message: "Cancelled." };
  });
}

export async function whatsappAction(_: AdminResult, f: FormData): Promise<AdminResult> {
  return adminAction("whatsapp.updated", "whatsapp", async () => {
    const d = z.object({ id, to: z.enum(["SENT", "DISMISSED"]) }).parse(Object.fromEntries(f));
    const { count } = await db.whatsAppMessage.updateMany({
      where: { id: d.id, status: "SUGGESTED" },
      data: { status: d.to, sentAt: d.to === "SENT" ? new Date() : null },
    });
    if (!count) throw new AdminError("Already handled.");
    return { id: d.id, message: d.to === "SENT" ? "Marked as sent." : "Dismissed.", meta: { to: d.to } };
  });
}
