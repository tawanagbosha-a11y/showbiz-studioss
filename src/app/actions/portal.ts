"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { siteUrl } from "@/config/seo";
import {
  beginTwoFactor, checkSecondFactor, confirmTwoFactor, disableTwoFactor, passwordLogin, resetPassword, setPassword,
} from "@/lib/auth/account";
import { passwordProblem } from "@/lib/auth/password";
import { signValue, verifySigned } from "@/lib/auth/secretbox";
import { endOtherSessions, endSession, getSessionUser, startSession } from "@/lib/auth/session";
import { consumeLoginToken, createLoginToken, LINK_LIFETIME } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { loginLinkEmail, resetPasswordEmail } from "@/lib/email/templates";
import { limited } from "@/lib/security/guard";
import { requireClient } from "@/lib/portal/auth";

export type LinkState = { status: "idle" } | { status: "sent" } | { status: "error"; message: string };
export type FormState = { status: "idle" } | { status: "ok"; message?: string } | { status: "error"; message: string; email?: string };

const TWO_FA_COOKIE = "sbz_2fa";
const emailSchema = z.string().trim().toLowerCase().email();
const cookieOpts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/portal" };

/** After the first factor: either straight in, or on to the 2FA code page. */
async function completeSignIn(userId: string, method: string): Promise<never> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { twoFactorEnabledAt: true } });
  const jar = await cookies();
  if (user?.twoFactorEnabledAt) {
    jar.set(TWO_FA_COOKIE, signValue(`${userId}:${method}`, 10 * 60_000), { ...cookieOpts, maxAge: 600 });
    redirect("/portal/2fa");
  }
  await startSession(userId, (await headers()).get("user-agent"));
  await db.activityLog.create({ data: { actorId: userId, action: "portal.signed_in", entityType: "user", entityId: userId, meta: { method } } });
  redirect("/portal");
}

async function findClientUser(email: string) {
  const user = await db.user.findUnique({ where: { email }, include: { client: true } });
  return user && user.role === "CLIENT" && user.client && !user.deletedAt ? { ...user, client: user.client } : null;
}

const recentLinks = (userId: string) =>
  db.loginToken.count({ where: { userId, createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } } });

// ---------- Email link ----------

/** "Email me a sign-in link". Same answer whether or not the email exists, so nobody can probe for clients. */
export async function requestLoginLink(_prev: LinkState, form: FormData): Promise<LinkState> {
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };
  const busy = await limited("emailLink");
  if (busy) return { status: "error", message: busy };
  const user = await findClientUser(parsed.data);
  if (user && (await recentLinks(user.id)) < 5) {
    const token = await createLoginToken(db, user.id, "LOGIN");
    const { subject, html, text } = await loginLinkEmail({ name: user.client.name, url: `${siteUrl}/portal/verify?token=${token}`, minutes: LINK_LIFETIME.LOGIN / 60_000 });
    await sendEmail({ to: user.email, subject, html, text, template: "login-link", idempotencyKey: `login:${token.slice(0, 16)}` });
  }
  return { status: "sent" };
}

/** Second step of a sign-in link: the person pressed the button (email scanners don't), so use the token. */
export async function verifyLoginLink(_prev: LinkState, form: FormData): Promise<LinkState> {
  const userId = await consumeLoginToken(db, String(form.get("token") ?? ""));
  if (!userId) return { status: "error", message: "This link has expired or was already used. Request a new one below." };
  return completeSignIn(userId, "email-link");
}

// ---------- Password ----------

export async function signInWithPassword(_prev: FormState, form: FormData): Promise<FormState> {
  const email = emailSchema.safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  const typed = String(form.get("email") ?? "").slice(0, 200); // keep it in the box after a mistake
  if (!email.success || !password) return { status: "error", message: "Enter your email and password.", email: typed };
  const busy = await limited("signin");
  if (busy) return { status: "error", message: busy, email: typed };
  const r = await passwordLogin(db, email.data, password);
  if (!r.ok) return { status: "error", message: r.error, email: typed };
  return completeSignIn(r.userId, "password");
}

export async function submitSecondFactor(_prev: FormState, form: FormData): Promise<FormState> {
  const jar = await cookies();
  const pending = verifySigned(jar.get(TWO_FA_COOKIE)?.value);
  if (!pending) return { status: "error", message: "That took too long. Please sign in again." };
  const [userId, method] = pending.split(":");
  const busy = await limited("twofa");
  if (busy) return { status: "error", message: busy };
  const r = await checkSecondFactor(db, userId, String(form.get("code") ?? ""));
  if (!r.ok) return { status: "error", message: r.error };
  jar.delete({ name: TWO_FA_COOKIE, path: "/portal" });
  await startSession(userId, (await headers()).get("user-agent"));
  await db.activityLog.create({ data: { actorId: userId, action: "portal.signed_in", entityType: "user", entityId: userId, meta: { method, twoFactor: r.usedRecovery ? "backup-code" : "app" } } });
  redirect(r.usedRecovery ? "/portal/security?backup-used=1" : "/portal");
}

// ---------- Forgot / reset password ----------

export async function requestPasswordReset(_prev: LinkState, form: FormData): Promise<LinkState> {
  const parsed = emailSchema.safeParse(form.get("email"));
  if (!parsed.success) return { status: "error", message: "Please enter a valid email address." };
  const busy = await limited("emailLink");
  if (busy) return { status: "error", message: busy };
  const user = await findClientUser(parsed.data);
  if (user && (await recentLinks(user.id)) < 5) {
    const token = await createLoginToken(db, user.id, "RESET");
    const { subject, html, text } = await resetPasswordEmail({ name: user.client.name, url: `${siteUrl}/portal/reset?token=${token}`, minutes: LINK_LIFETIME.RESET / 60_000 });
    await sendEmail({ to: user.email, subject, html, text, template: "password-reset", idempotencyKey: `reset:${token.slice(0, 16)}` });
  }
  return { status: "sent" };
}

export async function completePasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { status: "error", message: "The two passwords don't match." };
  const token = String(form.get("token") ?? "");
  // Check the password first, so a weak one doesn't use up the link.
  const problem = passwordProblem(password);
  if (problem) return { status: "error", message: problem };
  const userId = await consumeLoginToken(db, token, new Date(), ["RESET"]);
  if (!userId) return { status: "error", message: "This reset link has expired or was already used. Ask for a new one." };
  const r = await resetPassword(db, userId, password);
  if (!r.ok) return { status: "error", message: r.error };
  await db.activityLog.create({ data: { actorId: userId, action: "portal.password_reset", entityType: "user", entityId: userId } });
  return completeSignIn(userId, "password-reset");
}

// ---------- Signed-in security settings ----------

export async function changePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireClient();
  const next = String(form.get("password") ?? "");
  if (next !== String(form.get("confirm") ?? "")) return { status: "error", message: "The two new passwords don't match." };
  const r = await setPassword(db, user.id, next, String(form.get("current") ?? ""));
  if (!r.ok) return { status: "error", message: r.error };
  await endOtherSessions(user.id);
  await db.activityLog.create({ data: { actorId: user.id, action: "portal.password_set", entityType: "user", entityId: user.id } });
  return { status: "ok", message: "Password saved. Other devices have been signed out." };
}

export type TwoFaSetup = { status: "idle" } | { status: "scan"; secret: string; qr: string } | { status: "codes"; codes: string[] } | { status: "error"; message: string; secret?: string; qr?: string };

export async function startTwoFactor(): Promise<TwoFaSetup> {
  const { user } = await requireClient();
  const s = await beginTwoFactor(db, user.id);
  if (!s) return { status: "error", message: "Two-step sign-in is already on." };
  const qr = await QRCode.toString(s.url, { type: "svg", margin: 1, color: { dark: "#06122e", light: "#ffffff" } });
  return { status: "scan", secret: s.secret, qr };
}

export async function finishTwoFactor(prev: TwoFaSetup, form: FormData): Promise<TwoFaSetup> {
  const { user } = await requireClient();
  const r = await confirmTwoFactor(db, user.id, String(form.get("code") ?? ""));
  if (!r.ok) return { status: "error", message: r.error, ...(prev.status === "scan" || prev.status === "error" ? { secret: prev.secret, qr: prev.qr } : {}) };
  await endOtherSessions(user.id);
  await db.activityLog.create({ data: { actorId: user.id, action: "portal.2fa_enabled", entityType: "user", entityId: user.id } });
  return { status: "codes", codes: r.recoveryCodes };
}

export async function turnOffTwoFactor(_prev: FormState, form: FormData): Promise<FormState> {
  const { user } = await requireClient();
  const r = await disableTwoFactor(db, user.id, String(form.get("code") ?? ""));
  if (!r.ok) return { status: "error", message: r.error };
  await db.activityLog.create({ data: { actorId: user.id, action: "portal.2fa_disabled", entityType: "user", entityId: user.id } });
  return { status: "ok", message: "Two-step sign-in is off." };
}

export async function signOutEverywhere() {
  const user = await getSessionUser();
  if (user) await db.session.deleteMany({ where: { userId: user.id } });
  await endSession();
  redirect("/portal/login?signed-out=1");
}

export async function signOut() {
  await endSession();
  redirect("/portal/login?signed-out=1");
}
