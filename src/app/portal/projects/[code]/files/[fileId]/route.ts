import { getSessionUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { getDownloadableFile } from "@/lib/portal/data";
import { getObjectStream } from "@/lib/storage";
import { isInlineImage } from "@/lib/storage/filetypes";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Private file download. Same "not found" for missing, other client's, or signed-out. */
export async function GET(req: Request, ctx: RouteContext<"/portal/projects/[code]/files/[fileId]">) {
  const user = await getSessionUser();
  if (!user?.client || user.role !== "CLIENT") return notFound();
  const { code, fileId } = await ctx.params;
  const file = await getDownloadableFile(db, user.client.id, code, fileId);
  if (!file) return notFound();
  if (file.locked) return new Response("Final files unlock when the final payment clears.", { status: 403, headers: { "Cache-Control": "no-store" } });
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
