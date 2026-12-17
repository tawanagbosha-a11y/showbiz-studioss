import { getAdmin } from "@/lib/admin/session";
import { db } from "@/lib/db";
import { getObjectStream } from "@/lib/storage";
import { isInlineImage } from "@/lib/storage/filetypes";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Portfolio cover images: public once published + client-approved; the studio can always preview. */
export async function GET(_req: Request, ctx: RouteContext<"/media/portfolio/[id]">) {
  const { id } = await ctx.params;
  const item = await db.portfolioItem.findFirst({ where: { id, deletedAt: null } });
  if (!item?.coverImageKey || item.coverImageKey.startsWith("/")) return notFound();
  const isPublic = item.published && !!item.clientApprovedAt;
  if (!isPublic && !(await getAdmin())) return notFound();
  const obj = await getObjectStream(item.coverImageKey);
  if (!obj) return notFound();
  const ext = item.coverImageKey.split(".").pop() ?? "";
  const mime = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" }[ext] ?? "application/octet-stream";
  if (!isInlineImage(mime)) return notFound();
  return new Response(obj.stream, {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(obj.size),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": isPublic ? "public, max-age=3600" : "private, no-store",
    },
  });
}
