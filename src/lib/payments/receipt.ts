import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "@prisma/client";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { addressLine, isPlaceholder, type Business } from "@/config/business";
import { site } from "@/config/site";
import { formatMoney } from "@/lib/money";
import { invoiceTotals } from "@/lib/portal/billing";

/** A confirmed payment with everything a receipt shows. clientId limits it to that client's own (portal). */
export async function getReceipt(db: PrismaClient, receiptNumber: string, clientId?: string) {
  return db.payment.findFirst({
    where: { receiptNumber, status: "SUCCEEDED", deletedAt: null, ...(clientId ? { invoice: { clientId } } : {}) },
    include: { invoice: { include: { client: true, project: { select: { code: true, title: true } }, payments: { where: { deletedAt: null } } } } },
  });
}
type Receipt = NonNullable<Awaited<ReturnType<typeof getReceipt>>>;

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { midnight: hex("#06122e"), navy: hex("#0a1f4d"), electric: hex("#3d7bff"), sky: hex("#8dbbff"), ice: hex("#d6e6ff"), ink: hex("#0a1f4d"), grey: hex("#5a6b8c"), line: hex("#c9d8f2") };
const safe = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\u2212/g, "-").replace(/[^\x20-\xff]/g, "");
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const METHOD = { CARD: "Card (Visa/Mastercard)", MOBILE_MONEY: "Mobile money (EcoCash/OneMoney)", BANK_TRANSFER: "Bank transfer", CASH: "Cash", OTHER: "Other" } as const;

/** A4 payment receipt in the same Blue-on-Blue style as invoices. */
export async function renderReceiptPdf(r: Receipt, biz: Business): Promise<Uint8Array> {
  const inv = r.invoice;
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Receipt ${r.receiptNumber} - ${site.name}`);
  pdf.setAuthor(site.name);
  const page = pdf.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const m = (minor: number) => safe(formatMoney(minor, r.currency));
  const M = 48;
  const text = (p: PDFPage, s: string, x: number, y: number, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; align?: "left" | "right" } = {}) => {
    const font = o.font ?? regular, size = o.size ?? 10, str = safe(s);
    p.drawText(str, { x: o.align === "right" ? x - font.widthOfTextAtSize(str, size) : x, y, font, size, color: o.color ?? C.ink });
  };

  page.drawRectangle({ x: 0, y: height - 130, width, height: 130, color: C.midnight });
  page.drawRectangle({ x: 0, y: height - 134, width, height: 4, color: C.electric });
  try {
    const png = await pdf.embedPng(await readFile(path.join(process.cwd(), "public/brand/logo-ice-knockout.png")));
    const h = 78;
    page.drawImage(png, { x: M, y: height - 104, width: (png.width / png.height) * h, height: h });
  } catch { text(page, site.name, M, height - 70, { font: bold, size: 20, color: C.ice }); }
  text(page, "PAYMENT RECEIPT", width - M, height - 52, { font: bold, size: 9, color: C.electric, align: "right" });
  text(page, r.receiptNumber ?? "", width - M, height - 78, { font: serif, size: 24, color: C.ice, align: "right" });
  text(page, `Received ${dateFmt.format(r.receivedAt ?? r.createdAt)}`, width - M, height - 96, { size: 9, color: C.sky, align: "right" });

  let y = height - 175;
  text(page, "RECEIVED FROM", M, y, { font: bold, size: 8, color: C.electric });
  text(page, "RECEIVED BY", width - M, y, { font: bold, size: 8, color: C.electric, align: "right" });
  y -= 16;
  text(page, inv.client.name, M, y, { font: bold, size: 11 });
  text(page, site.name, width - M, y, { font: bold, size: 11, align: "right" });
  y -= 14;
  text(page, [inv.client.company, `Client ID ${inv.client.clientId}`].filter(Boolean).join(" · "), M, y, { color: C.grey });
  text(page, addressLine(biz), width - M, y, { color: C.grey, align: "right" });
  y -= 14;
  text(page, inv.client.email, M, y, { color: C.grey });
  text(page, `${biz.phone} · ${biz.email}`, width - M, y, { color: C.grey, align: "right" });
  y -= 14;
  text(page, [isPlaceholder(biz.businessRegistration) ? "" : `Reg. no. ${biz.businessRegistration}`, isPlaceholder(biz.taxNumber) ? "" : `Tax no. ${biz.taxNumber}`].filter(Boolean).join(" · "), width - M, y, { color: C.grey, align: "right", size: 8 });

  y -= 44;
  page.drawRectangle({ x: M - 8, y: y - 8, width: width - 2 * M + 16, height: 24, color: C.navy });
  text(page, "DETAILS", M, y, { font: bold, size: 8, color: C.ice });
  text(page, `AMOUNT (${r.currency})`, width - M, y, { font: bold, size: 8, color: C.ice, align: "right" });
  y -= 28;
  const line = (label: string, value = "", strong = false) => {
    text(page, label, M, y, { font: strong ? bold : regular, size: strong ? 12 : 10 });
    if (value) text(page, value, width - M, y, { font: strong ? serif : regular, size: strong ? 16 : 10, align: "right" });
    y -= strong ? 26 : 18;
  };
  line(`Payment towards invoice ${inv.number}${inv.project ? ` - ${inv.project.code} ${inv.project.title}` : ""}`, m(r.amountMinor));
  if (r.feeMinor) line("Online payment fee (paid to the payment provider)", m(r.feeMinor));
  page.drawLine({ start: { x: M, y: y + 8 }, end: { x: width - M, y: y + 8 }, thickness: 0.5, color: C.line });
  y -= 6;
  line("Total paid", m(r.amountMinor + r.feeMinor), true);

  y -= 6;
  const t = invoiceTotals(inv);
  const rows: [string, string][] = [
    ["Method", METHOD[r.method]],
    ...(r.providerRef ? [["Transaction reference", r.providerRef] as [string, string]] : []),
    ...(r.reference ? [["Your reference", r.reference] as [string, string]] : []),
    ["Invoice total", m(t.total)],
    ["Still due on this invoice", t.due > 0 ? m(t.due) : "Nothing: paid in full"],
  ];
  for (const [k, v] of rows) { text(page, k, M, y, { color: C.grey }); text(page, v, width - M, y, { align: "right" }); y -= 16; }

  y -= 24;
  text(page, "Thank you for your business.", M, y, { font: bold, size: 11, color: C.electric });
  y -= 16;
  text(page, "Keep this receipt for your records. Deposits are non-refundable.", M, y, { size: 9, color: C.grey });

  page.drawRectangle({ x: 0, y: 0, width, height: 44, color: C.midnight });
  const foot = safe(`${site.name} (${site.altName}) · ${biz.suburb}, ${biz.city} · WhatsApp ${biz.phone} · ${biz.email}`);
  text(page, foot, (width - regular.widthOfTextAtSize(foot, 8)) / 2, 18, { size: 8, color: C.sky });
  return pdf.save();
}

export function pdfResponse(bytes: Uint8Array, filename: string) {
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
