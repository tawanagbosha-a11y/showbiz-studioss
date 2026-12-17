import { getAdmin } from "@/lib/admin/session";
import { db } from "@/lib/db";
import { getObjectStream } from "@/lib/storage";
import { isInlineImage } from "@/lib/storage/filetypes";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Studio download of any file on a project (finals included, whatever the payment state). */
export async function GET(req: Request, ctx: RouteContext<"/admin/projects/[code]/files/[fileId]">) {
  const admin = await getAdmin();
  if (!admin) return notFound();
  const { code, fileId } = await ctx.params;
  const file = await db.file.findFirst({ where: { id: fileId, deletedAt: null, project: { code } } });
  if (!file) return notFound();
  const obj = await getObjectStream(file.storageKey);
  if (!obj) return notFound();
  const inline = new URL(req.url).searchParams.get("inline") === "1" && isInlineImage(file.mimeType);
  const ascii = file.filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return new Response(obj.stream, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(obj.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
