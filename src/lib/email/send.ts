import "server-only";
import { db } from "@/lib/db";

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  template: string; // e.g. "welcome"
  idempotencyKey: string; // same key = never sent twice
};

export type SendResult = { status: "SENT" | "LOGGED" | "FAILED" | "SKIPPED"; id?: string; error?: string };

/**
 * Sends through Resend when RESEND_API_KEY is set; otherwise logs to the server console (dev).
 * Every message goes through the outbox first, so a retry or double-click never sends twice.
 * (Stage 8 moves sending onto a job queue with retries.)
 */
export async function sendEmail(msg: EmailMessage): Promise<SendResult> {
  const existing = await db.emailOutbox.findUnique({ where: { idempotencyKey: msg.idempotencyKey } });
  if (existing && (existing.status === "SENT" || existing.status === "LOGGED")) return { status: "SKIPPED", id: existing.id };

  const row =
    existing ??
    (await db.emailOutbox
      .create({ data: { idempotencyKey: msg.idempotencyKey, to: msg.to, subject: msg.subject, template: msg.template } })
      .catch(async () => db.emailOutbox.findUniqueOrThrow({ where: { idempotencyKey: msg.idempotencyKey } }))); // lost a race: use the winner's row

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM ?? "Showbiz Studios <onboarding@resend.dev>";

  if (!apiKey) {
    console.info(`[email:dev] to=${msg.to} subject="${msg.subject}"\n${msg.text}`);
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "LOGGED", attempts: { increment: 1 }, sentAt: new Date() } });
    return { status: "LOGGED", id: row.id };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": msg.idempotencyKey, // provider-side duplicate protection too
      },
      body: JSON.stringify({ from, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text, reply_to: process.env.EMAIL_REPLY_TO }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) throw new Error(`Resend ${res.status}: ${body.message ?? "unknown error"}`);
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "SENT", providerId: body.id, attempts: { increment: 1 }, sentAt: new Date(), error: null } });
    return { status: "SENT", id: row.id };
  } catch (e) {
    const error = (e as Error).message.slice(0, 500);
    console.error("[email] send failed", error);
    await db.emailOutbox.update({ where: { id: row.id }, data: { status: "FAILED", attempts: { increment: 1 }, error } });
    return { status: "FAILED", id: row.id, error };
  }
}
