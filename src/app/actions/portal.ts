"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { endSession, startSession } from "@/lib/auth/session";
import { consumeLoginToken, createLoginToken, LINK_LIFETIME } from "@/lib/auth/tokens";
import { sendEmail } from "@/lib/email/send";
import { loginLinkEmail } from "@/lib/email/templates";
import { siteUrl } from "@/config/seo";

export type LinkState = { status: "idle" } | { status: "sent" } | { status: "error"; message: string };

/** "Email me a sign-in link". Same answer whether or not the email exists, so nobody can probe for clients. */
export async function requestLoginLink(_prev: LinkState, form: FormData): Promise<LinkState> {
  const parsed = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };
  const email = parsed.data;

  const user = await db.user.findUnique({ where: { email }, include: { client: true } });
  if (user && user.role === "CLIENT" && user.client && !user.deletedAt) {
    const recent = await db.loginToken.count({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } });
    if (recent < 5) {
      const token = await createLoginToken(db, user.id, "LOGIN");
      const { subject, html, text } = loginLinkEmail({ name: user.client.name, url: `${siteUrl}/portal/verify?token=${token}`, minutes: LINK_LIFETIME.LOGIN / 60_000 });
      await sendEmail({ to: email, subject, html, text, template: "login-link", idempotencyKey: `login:${token.slice(0, 16)}` });
    }
  }
  return { status: "sent" };
}

/** Second step of a sign-in link: the person pressed the button (scanners don't), so use the token. */
export async function verifyLoginLink(_prev: LinkState, form: FormData): Promise<LinkState> {
  const userId = await consumeLoginToken(db, String(form.get("token") ?? ""));
  if (!userId) return { status: "error", message: "This link has expired or was already used. Request a new one below." };
  await startSession(userId, (await headers()).get("user-agent"));
  await db.activityLog.create({ data: { actorId: userId, action: "portal.signed_in", entityType: "user", entityId: userId } });
  redirect("/portal");
}

export async function signOut() {
  await endSession();
  redirect("/portal/login?signed-out=1");
}
