import { getSessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getReceipt, pdfResponse, renderReceiptPdf } from "@/lib/payments/receipt";
import { loadBusiness } from "@/lib/settings/business";

/** A client's own receipt (another client's number is simply "not found"). */
export async function GET(_req: Request, ctx: RouteContext<"/portal/receipts/[number]/pdf">) {
  const user = await getSessionUser();
  if (!user?.client || user.role !== "CLIENT") return new Response("Not found", { status: 404 });
  const { number } = await ctx.params;
  const r = await getReceipt(db, number, user.client.id);
  if (!r) return new Response("Not found", { status: 404 });
  return pdfResponse(await renderReceiptPdf(r, await loadBusiness()), `Showbiz-Studios-${number}.pdf`);
}
