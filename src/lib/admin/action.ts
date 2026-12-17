import "server-only";
import { unstable_rethrow } from "next/navigation";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import type { User } from "@prisma/client";
import { kickJobs } from "@/lib/automation/kick";
import { audit, requireAdmin } from "./session";

export type AdminResult = { ok: boolean; message: string; data?: unknown } | null;

/** A user-facing error from inside an admin action (shown as-is). */
export class AdminError extends Error {}

/**
 * Every admin Server Action runs through this:
 * session + 2FA + idle check → the change → audit log entry → cache refresh.
 */
export async function adminAction(
  action: string,
  entityType: string,
  fn: (admin: User) => Promise<{ id: string; message: string; tags?: string[]; meta?: Record<string, unknown>; data?: unknown }>,
): Promise<AdminResult> {
  try {
    const admin = await requireAdmin();
    const r = await fn(admin);
    await audit(admin.id, action, entityType, r.id, r.meta);
    r.tags?.forEach((t) => updateTag(t));
    refresh();
    kickJobs(); // any automation the change queued (deposit, stage email…) runs right after the response
    return { ok: true, message: r.message, data: r.data };
  } catch (e) {
    unstable_rethrow(e); // let redirects (e.g. session expired) through
    if (e instanceof z.ZodError) return { ok: false, message: e.issues[0].message };
    if (e instanceof AdminError) return { ok: false, message: e.message };
    console.error(`[admin] ${action} failed`, e);
    return { ok: false, message: "Couldn't save. Check the values and try again." };
  }
}
