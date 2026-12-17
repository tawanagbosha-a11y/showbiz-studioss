import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { hit, tooMany, type LimitName } from "./rate-limit";

/** The visitor's IP as the hosting proxy reports it (first X-Forwarded-For entry). */
export async function requestIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64) || null;
}

/** For Server Actions: returns a friendly error message when over the limit, else null. */
export async function limited(name: LimitName): Promise<string | null> {
  const r = await hit(db, name, await requestIp());
  return r.ok ? null : tooMany(r.retryAfterSec);
}
