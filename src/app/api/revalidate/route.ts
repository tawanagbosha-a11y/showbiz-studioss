import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";

/**
 * Refreshes every cached public page. scripts/start.sh calls it once the server is up, with a
 * one-time token it generated itself (pages built without database access get real data at once).
 * Also accepts the CRON_SECRET, for a manual refresh.
 */
const TAGS = ["settings", "rates", "portfolio", "testimonials"];

function allowed(req: Request) {
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  return [process.env.STARTUP_REVALIDATE_TOKEN, process.env.CRON_SECRET].some((s) => {
    if (!s || s.length < 24) return false;
    const want = Buffer.from(`Bearer ${s}`);
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

export async function POST(req: Request) {
  if (!allowed(req)) return new Response("Not found", { status: 404 });
  for (const t of TAGS) revalidateTag(t, { expire: 0 });
  return Response.json({ refreshed: TAGS }, { headers: { "Cache-Control": "no-store" } });
}
