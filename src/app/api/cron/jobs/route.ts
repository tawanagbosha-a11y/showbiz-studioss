import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { tick } from "@/lib/automation/tick";

/**
 * Runs the automation queue. Call it every few minutes from any scheduler
 * (the host's cron, GitHub Actions, cron-job.org…) with
 *   Authorization: Bearer <CRON_SECRET>
 * Without CRON_SECRET set, the endpoint is switched off.
 */
function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 24) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorised(req)) return new Response("Not found", { status: 404 });
  const result = await tick(db);
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
export const POST = GET;
