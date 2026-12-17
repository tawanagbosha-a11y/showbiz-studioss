"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { z } from "zod";
import { audit, clientIp, endAdminSession, startAdminSession } from "@/lib/admin/session";
import { beginTwoFactor, checkSecondFactor, confirmTwoFactor, passwordLogin, resetPassword } from "@/lib/auth/account";
import { passwordProblem } from "@/lib/auth/password";
import { signValue, verifySigned } from "@/lib/auth/secretbox";
import { consumeLoginToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { limited } from "@/lib/security/guard";

export type AuthState = { status: "idle" } | { status: "error"; message: string; email?: string };
export type SetupState =
  | { status: "idle" }
  | { status: "error"; message: string; qr?: string; secret?: string }
  | { status: "scan"; qr: string; secret: string }
  | { status: "done"; codes: string[] };

const PENDING = "sbz_admin_pending"; // "password OK, now the 2FA code" (10 minutes)
const SETUP = "sbz_admin_setup"; // "setup link used, now enrol 2FA" (20 minutes)
const opts = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/admin" };

export async function adminSignIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = z.string().trim().toLowerCase().email().safeParse(form.get("email"));
  const password = String(form.get("password") ?? "");
  const typed = String(form.get("email") ?? "").slice(0, 200);
  if (!email.success || !password) return { status: "error", message: "Enter your email and password.", email: typed };
  const busy = await limited("signin");
  if (busy) return { status: "error", message: busy, email: typed };
  const r = await passwordLogin(db, email.data, password, new Date(), "ADMIN");
  if (!r.ok) {
    // Failed studio sign-ins are logged too (no actor: we don't know who it really was)
    await db.activityLog.create({ data: { action: "admin.signin_failed", entityType: "user", entityId: email.data, ip: await clientIp() } });
    return { status: "error", message: r.error, email: typed };
  }
  if (!r.needs2fa) return { status: "error", message: "This account has no two-step sign-in yet. Use your setup link (npm run admin:create)." };
  (await cookies()).set(PENDING, signValue(r.userId, 10 * 60_000), { ...opts, maxAge: 600 });
  redirect("/admin/2fa");
}

export async function adminSecondFactor(_prev: AuthState, form: FormData): Promise<AuthState> {
  const jar = await cookies();
  const userId = verifySigned(jar.get(PENDING)?.value);
  if (!userId) return { status: "error", message: "That took too long. Please sign in again." };
  const busy = await limited("twofa");
  if (busy) return { status: "error", message: busy };
  const r = await checkSecondFactor(db, userId, String(form.get("code") ?? ""));
  if (!r.ok) return { status: "error", message: r.error };
  jar.delete({ name: PENDING, path: "/admin" });
  await startAdminSession(userId);
  await audit(userId, "admin.signed_in", "user", userId, { twoFactor: r.usedRecovery ? "backup-code" : "app" });
  redirect("/admin");
}

/** Setup link, step 1: choose a password. Then 2FA enrolment starts straight away (it's mandatory). */
export async function adminSetupPassword(_prev: SetupState, form: FormData): Promise<SetupState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { status: "error", message: "The two passwords don't match." };
  const problem = passwordProblem(password);
  if (problem) return { status: "error", message: problem };
  if (password.length < 14) return { status: "error", message: "Admin passwords need at least 14 characters." };
  const userId = await consumeLoginToken(db, String(form.get("token") ?? ""), new Date(), ["ADMIN_SETUP"]);
  if (!userId) return { status: "error", message: "This setup link has expired or was already used. Run npm run admin:create again." };
  const r = await resetPassword(db, userId, password); // also signs out every other session
  if (!r.ok) return { status: "error", message: r.error };
  await db.user.update({ where: { id: userId }, data: { twoFactorEnabledAt: null, twoFactorSecret: null, recoveryCodeHashes: [] } });
  const s = (await beginTwoFactor(db, userId))!;
  (await cookies()).set(SETUP, signValue(userId, 20 * 60_000), { ...opts, maxAge: 1200 });
  await audit(userId, "admin.password_set", "user", userId);
  return { status: "scan", secret: s.secret, qr: await QRCode.toString(s.url, { type: "svg", margin: 1 }) };
}

/** Setup link, step 2: confirm the authenticator code. Shows backup codes, then signs in. */
export async function adminSetupConfirm(_prev: SetupState, form: FormData): Promise<SetupState> {
  const userId = verifySigned((await cookies()).get(SETUP)?.value);
  if (!userId) return { status: "error", message: "That took too long. Run npm run admin:create for a new link." };
  const r = await confirmTwoFactor(db, userId, String(form.get("code") ?? ""));
  if (!r.ok) return { status: "error", message: r.error };
  (await cookies()).delete({ name: SETUP, path: "/admin" });
  await startAdminSession(userId);
  await audit(userId, "admin.2fa_enabled", "user", userId);
  return { status: "done", codes: r.recoveryCodes };
}

export async function adminSignOut() {
  await endAdminSession();
  redirect("/admin/login?signed-out=1");
}
