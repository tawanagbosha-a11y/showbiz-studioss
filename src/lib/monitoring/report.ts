import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { enqueue } from "@/lib/automation/queue";

/**
 * Error alerts. Every server error is logged as one JSON line (for the host's log viewer), and
 * the studio gets an email about it, at most once per hour per distinct problem (the job's
 * dedupe key includes the hour), so a crash loop can't flood the inbox.
 * Optional ALERT_WEBHOOK_URL also gets a JSON POST (Slack/Discord/Teams incoming webhook).
 */
export type ErrorReport = { message: string; where: string; digest?: string; stack?: string; kind: "request" | "job" };

export function signature(r: Pick<ErrorReport, "message" | "where">) {
  const msg = r.message.replace(/[0-9a-f]{8,}|\d+/gi, "#"); // ids and numbers vary; the problem doesn't
  return createHash("sha256").update(`${r.where}|${msg}`).digest("hex").slice(0, 16);
}

export async function reportError(db: PrismaClient, r: ErrorReport, now = new Date()) {
  const sig = signature(r);
  console.error(JSON.stringify({ level: "error", at: now.toISOString(), sig, ...r, stack: r.stack?.split("\n").slice(0, 8).join("\n") }));
  if (process.env.ERROR_ALERTS === "off") return;
  const hour = now.toISOString().slice(0, 13);
  await enqueue(db, {
    type: "monitor.error_alert",
    payload: { ...r, stack: r.stack?.slice(0, 2000), sig, firstSeen: now.toISOString() },
    dedupeKey: `alert:${sig}:${hour}`,
    maxAttempts: 3,
  });
  const hook = process.env.ALERT_WEBHOOK_URL;
  if (hook) {
    await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: `Showbiz Studios error (${r.kind}) at ${r.where}: ${r.message.slice(0, 300)}` }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});
  }
}
