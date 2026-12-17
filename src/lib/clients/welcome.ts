import "server-only";
import { db } from "@/lib/db";
import { createLoginToken, LINK_LIFETIME } from "@/lib/auth/tokens";
import { sendEmail, type SendResult } from "@/lib/email/send";
import { welcomeEmail } from "@/lib/email/templates";
import { siteUrl } from "@/config/seo";

/** Welcome email with client ID + one-time portal setup link. Sent at most once per client. */
export async function sendWelcome(clientDbId: string): Promise<SendResult> {
  const key = `welcome:${clientDbId}`;
  const prior = await db.emailOutbox.findUnique({ where: { idempotencyKey: key } });
  if (prior && (prior.status === "SENT" || prior.status === "LOGGED")) return { status: "SKIPPED", id: prior.id };

  const client = await db.client.findUniqueOrThrow({ where: { id: clientDbId } });
  if (!client.userId) return { status: "FAILED", error: "Client has no portal login" };

  const token = await createLoginToken(db, client.userId, "WELCOME");
  const { subject, html, text } = await welcomeEmail({
    name: client.name,
    clientId: client.clientId,
    setupUrl: `${siteUrl}/portal/verify?token=${token}`,
    linkDays: LINK_LIFETIME.WELCOME / 86_400_000,
  });
  return sendEmail({ to: client.email, subject, html, text, template: "welcome", idempotencyKey: key });
}
