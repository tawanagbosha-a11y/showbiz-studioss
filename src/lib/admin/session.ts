import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { hashToken, newToken } from "@/lib/auth/tokens";
import { db } from "@/lib/db";

/**
 * Studio (admin) sessions. Separate cookie and session "kind" from client sessions, so
 * a client cookie can never open /admin. Mandatory 2FA: an admin without 2FA gets no session.
 */
export const ADMIN_COOKIE = "sbz_admin";
export const ADMIN_IDLE_MINUTES = 30; // signed out after 30 minutes without activity
export const ADMIN_MAX_HOURS = 12; // and after 12 hours regardless

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64) || null;
}

export async function startAdminSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + ADMIN_MAX_HOURS * 3600_000);
  const h = await headers();
  await db.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt, kind: "ADMIN", userAgent: h.get("user-agent")?.slice(0, 300), ip: await clientIp() },
  });
  await db.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
  (await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", expires: expiresAt,
  });
}

/** Pure check, exported for tests: is this admin session still valid at `now`? */
export function adminSessionValid(s: { kind: string; expiresAt: Date; lastSeenAt: Date }, user: { role: string; deletedAt: Date | null; twoFactorEnabledAt: Date | null }, now = new Date()) {
  return s.kind === "ADMIN" && s.expiresAt > now && now.getTime() - s.lastSeenAt.getTime() <= ADMIN_IDLE_MINUTES * 60_000
    && user.role === "ADMIN" && !user.deletedAt && !!user.twoFactorEnabledAt;
}

export async function getAdmin() {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: true } });
  if (!session || !adminSessionValid(session, session.user)) return null;
  if (Date.now() - session.lastSeenAt.getTime() > 60_000) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  return session.user;
}

/** Every admin page and Server Action starts with this. */
export async function requireAdmin() {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login?expired=1");
  return admin;
}

export async function endAdminSession() {
  const jar = await cookies();
  const token = jar.get(ADMIN_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  jar.delete(ADMIN_COOKIE);
}

/** Audit log: who did what, to which record, from where. */
export async function audit(actorId: string, action: string, entityType: string, entityId: string, meta?: Record<string, unknown>) {
  await db.activityLog.create({
    data: { actorId, action, entityType, entityId, meta: meta ? JSON.parse(JSON.stringify(meta)) : undefined, ip: await clientIp() },
  });
}
