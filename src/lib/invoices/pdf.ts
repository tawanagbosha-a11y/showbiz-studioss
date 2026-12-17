import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { addressLine, isPlaceholder, type Business } from "@/config/business";
import { site } from "@/config/site";
import { formatMoney } from "@/lib/money";
import { invoiceTotals } from "@/lib/portal/billing";
import type { getInvoiceForClient } from "@/lib/portal/data";

type Inv = NonNullable<Awaited<ReturnType<typeof getInvoiceForClient>>>;

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { midnight: hex("#06122e"), navy: hex("#0a1f4d"), electric: hex("#3d7bff"), sky: hex("#8dbbff"), ice: hex("#d6e6ff"), ink: hex("#0a1f4d"), grey: hex("#5a6b8c"), line: hex("#c9d8f2") };
const safe = (s: string) => s.replace(/[\u00a0\u202f\u2009]/g, " ").replace(/\u2212/g, "-").replace(/[^\x20-\xff]/g, "");
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const TYPE_LABEL = { DEPOSIT: "Deposit", BALANCE: "Balance (final payment)", EXTRA: "Extra work" } as const;

/** A4 invoice PDF. Business registration and tax numbers come from site config (placeholders until supplied). */
export async function renderInvoicePdf(inv: Inv, biz: Business): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Invoice ${inv.number} - ${site.name}`);
  pdf.setAuthor(site.name);
  const page = pdf.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const m = (minor: number) => safe(formatMoney(minor, inv.currency));
  const M = 48;
  const text = (p: PDFPage, s: string, x: number, y: number, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; align?: "left" | "right" } = {}) => {
    const font = o.font ?? regular, size = o.size ?? 10, str = safe(s);
    p.drawText(str, { x: o.align === "right" ? x - font.widthOfTextAtSize(str, size) : x, y, font, size, color: o.color ?? C.ink });
  };
  const t = invoiceTotals(inv);

  page.drawRectangle({ x: 0, y: height - 130, width, height: 130, color: C.midnight });
  page.drawRectangle({ x: 0, y: height - 134, width, height: 4, color: C.electric });
  try {
    const png = await pdf.embedPng(await readFile(path.join(process.cwd(), "public/brand/logo-ice-knockout.png")));
    const h = 78;
    page.drawImage(png, { x: M, y: height - 104, width: (png.width / png.height) * h, height: h });
  } catch { text(page, site.name, M, height - 70, { font: bold, size: 20, color: C.ice }); }
  text(page, t.isPaid ? "INVOICE · PAID" : "INVOICE", width - M, height - 52, { font: bold, size: 9, color: C.electric, align: "right" });
  text(page, inv.number, width - M, height - 78, { font: serif, size: 24, color: C.ice, align: "right" });
  text(page, `Issued ${dateFmt.format(inv.createdAt)}`, width - M, height - 96, { size: 9, color: C.sky, align: "right" });
  text(page, t.isPaid && inv.paidAt ? `Paid ${dateFmt.format(inv.paidAt)}` : `Due ${dateFmt.format(inv.dueDate)}`, width - M, height - 109, { size: 9, color: C.ice, align: "right" });

  let y = height - 175;
  text(page, "BILL TO", M, y, { font: bold, size: 8, color: C.electric });
  text(page, "FROM", width - M, y, { font: bold, size: 8, color: C.electric, align: "right" });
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

  y -= 40;
  page.drawRectangle({ x: M - 8, y: y - 8, width: width - 2 * M + 16, height: 24, color: C.navy });
  text(page, "DESCRIPTION", M, y, { font: bold, size: 8, color: C.ice });
  text(page, `AMOUNT (${inv.currency})`, width - M, y, { font: bold, size: 8, color: C.ice, align: "right" });
  y -= 28;
  text(page, `${TYPE_LABEL[inv.type]}${inv.project ? ` - ${inv.project.code} ${inv.project.title}` : ""}`, M, y);
  text(page, m(inv.amountMinor), width - M, y, { align: "right" });
  y -= 10;
  page.drawLine({ start: { x: M, y }, end: { x: width - M, y }, thickness: 0.5, color: C.line });
  y -= 26;
  const row = (label: string, value: string, strong = false) => {
    text(page, label, 330, y, { font: strong ? bold : regular, size: strong ? 12 : 10 });
    text(page, value, width - M, y, { font: strong ? serif : regular, size: strong ? 16 : 10, align: "right" });
    y -= strong ? 24 : 16;
  };
  if (inv.taxMinor > 0) row("Tax", m(inv.taxMinor));
  row(`Total (${inv.currency})`, m(t.total), true);
  row("Paid", m(t.paid));
  row("Amount due", m(t.due), true);

  if (inv.payments.length) {
    y -= 16;
    text(page, "PAYMENTS RECEIVED", M, y, { font: bold, size: 8, color: C.electric });
    y -= 16;
    for (const p of inv.payments.filter((p) => p.status === "SUCCEEDED")) {
      text(page, `${dateFmt.format(p.receivedAt ?? p.createdAt)} · ${p.method.replace(/_/g, " ").toLowerCase()}`, M, y, { color: C.grey });
      text(page, m(p.amountMinor), width - M, y, { color: C.grey, align: "right" });
      y -= 14;
    }
  }

  y -= 20;
  text(page, "NOTES", M, y, { font: bold, size: 8, color: C.electric });
  y -= 16;
  const notes = [
    inv.type === "DEPOSIT" ? "Work starts when this deposit is paid. Deposits are non-refundable." : null,
    inv.type === "BALANCE" ? "Final files unlock in your portal as soon as this payment clears." : null,
    `Please quote ${inv.number} as the payment reference.`,
    biz.paymentInstructions ? `How to pay: ${biz.paymentInstructions.replace(/\s+/g, " ")}` : null,
    "Ownership of final artwork transfers to you when the balance is paid in full.",
  ].filter(Boolean) as string[];
  for (const n of notes) { text(page, `-  ${n}`, M, y, { size: 9, color: C.grey }); y -= 14; }

  page.drawRectangle({ x: 0, y: 0, width, height: 44, color: C.midnight });
  const foot = safe(`${site.name} (${site.altName}) · ${biz.suburb}, ${biz.city} · WhatsApp ${biz.phone} · ${biz.email}`);
  text(page, foot, (width - regular.widthOfTextAtSize(foot, 8)) / 2, 18, { size: 8, color: C.sky });
  return pdf.save();
}
