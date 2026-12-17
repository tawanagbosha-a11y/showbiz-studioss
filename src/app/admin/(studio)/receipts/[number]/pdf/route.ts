import { getAdmin } from "@/lib/admin/session";
import { db } from "@/lib/db";
import { getReceipt, pdfResponse, renderReceiptPdf } from "@/lib/payments/receipt";
import { loadBusiness } from "@/lib/settings/business";

export async function GET(_req: Request, ctx: RouteContext<"/admin/receipts/[number]/pdf">) {
  if (!(await getAdmin())) return new Response("Not found", { status: 404 });
  const { number } = await ctx.params;
  const r = await getReceipt(db, number);
  if (!r) return new Response("Not found", { status: 404 });
  return pdfResponse(await renderReceiptPdf(r, await loadBusiness()), `Showbiz-Studios-${number}.pdf`);
}
