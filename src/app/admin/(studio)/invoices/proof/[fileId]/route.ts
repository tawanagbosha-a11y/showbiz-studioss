import { getAdmin } from "@/lib/admin/session";
import { db } from "@/lib/db";
import { getObjectStream } from "@/lib/storage";
import { isInlineImage } from "@/lib/storage/filetypes";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/** Studio view of a proof-of-payment upload (images open in the browser, PDFs download). */
export async function GET(_req: Request, ctx: RouteContext<"/admin/invoices/proof/[fileId]">) {
  if (!(await getAdmin())) return notFound();
  const { fileId } = await ctx.params;
  const file = await db.file.findFirst({ where: { id: fileId, kind: "PROOF_OF_PAYMENT", deletedAt: null } });
  if (!file) return notFound();
  const obj = await getObjectStream(file.storageKey);
  if (!obj) return notFound();
  const inline = isInlineImage(file.mimeType);
  const ascii = file.filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return new Response(obj.stream, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(obj.size),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${ascii}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
