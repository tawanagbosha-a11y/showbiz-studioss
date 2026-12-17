import { createHash } from "node:crypto";
import type { PrismaClient } from "@prisma/client";

/**
 * Limits per action, per IP (hashed, never stored raw). Fixed windows, counted in Postgres so
 * every server instance shares the same numbers. Generous enough for a real person; stops scripts.
 */
export const LIMITS = {
  enquiry: { max: 20, windowSec: 3600 }, // enquiry + quote forms
  signin: { max: 20, windowSec: 900 }, // password sign-in (client + admin)
  twofa: { max: 15, windowSec: 600 },
  emailLink: { max: 10, windowSec: 3600 }, // "email me a link" / forgot password
  payment: { max: 20, windowSec: 3600 },
  proof: { max: 10, windowSec: 3600 },
} as const;
export type LimitName = keyof typeof LIMITS;

export const ipKey = (ip: string | null | undefined) =>
  createHash("sha256").update(`sbz:${ip || "unknown"}`).digest("hex").slice(0, 24);

/** Counts one hit. Returns ok=false once the window's limit is passed (the hit is still counted). */
export async function hit(db: PrismaClient, name: LimitName, ip: string | null | undefined, now = new Date()) {
  if (process.env.RATE_LIMIT === "off") return { ok: true, retryAfterSec: 0 };
  const { max, windowSec } = LIMITS[name];
  const start = new Date(Math.floor(now.getTime() / (windowSec * 1000)) * windowSec * 1000);
  const key = `${name}:${ipKey(ip)}`;
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits ("key", "windowStart", "count") VALUES (${key}, ${start}, 1)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN rate_limits."windowStart" = EXCLUDED."windowStart" THEN rate_limits."count" + 1 ELSE 1 END,
      "windowStart" = EXCLUDED."windowStart"
    RETURNING "count"`;
  const count = Number(rows[0]?.count ?? 1);
  const retryAfterSec = Math.ceil((start.getTime() + windowSec * 1000 - now.getTime()) / 1000);
  return { ok: count <= max, retryAfterSec };
}

export const tooMany = (retryAfterSec: number) =>
  `Too many tries from this connection. Please wait ${Math.max(1, Math.ceil(retryAfterSec / 60))} minute${retryAfterSec > 60 ? "s" : ""} and try again, or WhatsApp us.`;

/** Drops windows that ended more than a day ago. */
export const sweepRateLimits = (db: PrismaClient, now = new Date()) =>
  db.rateLimit.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - 86_400_000) } } });
