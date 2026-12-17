import { kickJobs } from "@/lib/automation/kick";
import { db } from "@/lib/db";
import { handleWebhook } from "@/lib/payments/online";

/**
 * Paynow's server calls this when a payment changes. We check the signature, then ask Paynow
 * ourselves (using the status URL we stored) before crediting anything, so a forged or
 * replayed call can't mark an invoice paid. Repeats are harmless.
 */
export async function POST(req: Request) {
  const body = (await req.text()).slice(0, 10_000);
  const r = await handleWebhook(db, body);
  if (!r.ok) return new Response("rejected", { status: r.status });
  kickJobs(); // receipt + deposit emails go out right after we answer Paynow
  return new Response("ok", { status: 200, headers: { "Cache-Control": "no-store" } });
}
