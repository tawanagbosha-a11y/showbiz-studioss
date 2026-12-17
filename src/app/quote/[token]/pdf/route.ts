import { loadBusiness } from "@/lib/settings/business";
import { db } from "@/lib/db";
import { getQuoteByToken } from "@/lib/quotes/get";
import { renderQuotePdf } from "@/lib/quotes/pdf";

export async function GET(_req: Request, ctx: RouteContext<"/quote/[token]/pdf">) {
  const { token } = await ctx.params;
  const q = await getQuoteByToken(token);
  if (!q) return new Response("Not found", { status: 404 });

  const unpriced = q.unpricedServices.length
    ? (await db.service.findMany({ where: { slug: { in: q.unpricedServices } }, select: { name: true } })).map((s) => s.name)
    : [];
  const bytes = await renderQuotePdf(q, unpriced, await loadBusiness());

  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="Showbiz-Studios-${q.number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
