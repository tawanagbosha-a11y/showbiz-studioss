import { loadBusiness } from "@/lib/settings/business";
import { getSessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { renderInvoicePdf } from "@/lib/invoices/pdf";
import { getInvoiceForClient } from "@/lib/portal/data";

export async function GET(_req: Request, ctx: RouteContext<"/portal/invoices/[number]/pdf">) {
  const user = await getSessionUser();
  if (!user?.client || user.role !== "CLIENT") return new Response("Not found", { status: 404 });
  const { number } = await ctx.params;
  const inv = await getInvoiceForClient(db, user.client.id, number);
  if (!inv) return new Response("Not found", { status: 404 });
  const bytes = await renderInvoicePdf(inv, await loadBusiness());
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Showbiz-Studios-${inv.number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
