import type { PrismaClient } from "@prisma/client";

/**
 * WhatsApp, provider-agnostic.
 * Today: "link" provider. It can't send by itself, so each message is saved as a prefilled
 * click-to-chat link in Admin > Automation, and the studio sends it with one tap.
 * Later: a WhatsApp Business (Cloud API) provider implements the same send() and messages go
 * out directly. That's paid per conversation, so it stays off until the owner says yes.
 */
export type WhatsAppDraft = { dedupeKey: string; to: string; body: string; context: string; label: string; clientId?: string | null };
export type WhatsAppSendResult = { status: "SUGGESTED" | "SENT" | "FAILED"; link?: string; providerRef?: string; error?: string };

export interface WhatsAppProvider {
  readonly name: string;
  send(msg: { to: string; body: string }): Promise<WhatsAppSendResult>;
}

export const clickToChat = (to: string, body: string) => `https://wa.me/${to.replace(/\D/g, "")}?text=${encodeURIComponent(body)}`;

export const linkProvider: WhatsAppProvider = {
  name: "link",
  async send({ to, body }) {
    return { status: "SUGGESTED", link: clickToChat(to, body) };
  },
};

export function whatsappProvider(): WhatsAppProvider {
  // Add the Cloud API provider here when approved (WHATSAPP_PROVIDER=cloud-api + token).
  return linkProvider;
}

/** Queue a WhatsApp message to a client. Idempotent by dedupeKey. Skips clients without a number. */
export async function queueWhatsApp(db: PrismaClient, d: WhatsAppDraft, provider = whatsappProvider()) {
  if (!d.to || !/^\+?\d{7,15}$/.test(d.to.replace(/\s/g, ""))) return null;
  const existing = await db.whatsAppMessage.findUnique({ where: { dedupeKey: d.dedupeKey } });
  if (existing) return existing;
  const r = await provider.send({ to: d.to, body: d.body });
  return db.whatsAppMessage.create({
    data: {
      dedupeKey: d.dedupeKey, to: d.to, body: d.body, context: d.context, label: d.label, clientId: d.clientId ?? null,
      provider: provider.name, link: r.link ?? null, providerRef: r.providerRef ?? null, status: r.status, error: r.error ?? null,
      sentAt: r.status === "SENT" ? new Date() : null,
    },
  }).catch(() => db.whatsAppMessage.findUniqueOrThrow({ where: { dedupeKey: d.dedupeKey } })); // lost a race
}
