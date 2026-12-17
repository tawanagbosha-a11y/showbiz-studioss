import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { siteUrl } from "@/config/seo";
import { addressLine, type Business } from "@/config/business";
import { site } from "@/config/site";
import { formatMoney } from "@/lib/money";
import type { PublicQuote } from "./get";

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = { midnight: hex("#06122e"), navy: hex("#0a1f4d"), electric: hex("#3d7bff"), sky: hex("#8dbbff"), ice: hex("#d6e6ff"), ink: hex("#0a1f4d"), grey: hex("#5a6b8c"), line: hex("#c9d8f2") };

// Standard PDF fonts only cover Latin-1: swap characters Intl may use that they can't draw
const safe = (s: string) => s.replace(/[   ]/g, " ").replace(/[−]/g, "-").replace(/[^\x20-\xff]/g, "");
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

/** A4 quote PDF, ~20 KB, no headless browser needed. */
export async function renderQuotePdf(q: PublicQuote, unpricedNames: string[], biz: Business): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Quote ${q.number} - ${site.name}`);
  pdf.setAuthor(site.name);
  const page = pdf.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const m = (minor: number) => safe(formatMoney(minor, q.currency));
  const M = 48;

  const text = (p: PDFPage, s: string, x: number, y: number, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; align?: "left" | "right" } = {}) => {
    const font = o.font ?? regular, size = o.size ?? 10, str = safe(s);
    const w = font.widthOfTextAtSize(str, size);
    p.drawText(str, { x: o.align === "right" ? x - w : x, y, font, size, color: o.color ?? C.ink });
  };

  // Header band
  page.drawRectangle({ x: 0, y: height - 130, width, height: 130, color: C.midnight });
  page.drawRectangle({ x: 0, y: height - 134, width, height: 4, color: C.electric });
  try {
    const png = await pdf.embedPng(await readFile(path.join(process.cwd(), "public/brand/logo-ice-knockout.png")));
    const h = 78, w = (png.width / png.height) * h;
    page.drawImage(png, { x: M, y: height - 104, width: w, height: h });
  } catch { text(page, site.name, M, height - 70, { font: bold, size: 20, color: C.ice }); }
  text(page, "QUOTE", width - M, height - 52, { font: bold, size: 9, color: C.electric, align: "right" });
  text(page, q.number, width - M, height - 78, { font: serif, size: 24, color: C.ice, align: "right" });
  text(page, `Issued ${dateFmt.format(q.createdAt)}`, width - M, height - 96, { size: 9, color: C.sky, align: "right" });
  text(page, `Valid until ${dateFmt.format(q.validUntil)}`, width - M, height - 109, { size: 9, color: C.ice, align: "right" });

  // Parties
  let y = height - 175;
  text(page, "PREPARED FOR", M, y, { font: bold, size: 8, color: C.electric });
  text(page, "FROM", width - M, y, { font: bold, size: 8, color: C.electric, align: "right" });
  y -= 16;
  text(page, q.enquiry?.name ?? "", M, y, { font: bold, size: 11 });
  text(page, site.name, width - M, y, { font: bold, size: 11, align: "right" });
  y -= 14;
  text(page, q.enquiry?.company ?? "", M, y, { color: C.grey });
  text(page, addressLine(biz), width - M, y, { color: C.grey, align: "right" });
  y -= 14;
  text(page, q.enquiry?.email ?? "", M, y, { color: C.grey });
  text(page, `${biz.phone} · ${biz.email}`, width - M, y, { color: C.grey, align: "right" });

  // Items table
  y -= 40;
  const cols = { item: M, qty: 360, unit: 440, amount: width - M };
  page.drawRectangle({ x: M - 8, y: y - 8, width: width - 2 * M + 16, height: 24, color: C.navy });
  text(page, "ITEM", cols.item, y, { font: bold, size: 8, color: C.ice });
  text(page, "QTY", cols.qty, y, { font: bold, size: 8, color: C.ice, align: "right" });
  text(page, "UNIT", cols.unit, y, { font: bold, size: 8, color: C.ice, align: "right" });
  text(page, `AMOUNT (${q.currency})`, cols.amount, y, { font: bold, size: 8, color: C.ice, align: "right" });
  y -= 28;
  for (const i of q.items) {
    text(page, i.description, cols.item, y, { size: 10 });
    text(page, String(i.quantity), cols.qty, y, { align: "right" });
    text(page, m(i.unitMinor), cols.unit, y, { align: "right", color: C.grey });
    text(page, m(i.totalMinor), cols.amount, y, { align: "right" });
    y -= 10;
    page.drawLine({ start: { x: M, y }, end: { x: width - M, y }, thickness: 0.5, color: C.line });
    y -= 16;
  }

  // Totals
  const row = (label: string, value: string, o: { strong?: boolean; color?: ReturnType<typeof rgb> } = {}) => {
    text(page, label, 330, y, { font: o.strong ? bold : regular, size: o.strong ? 12 : 10, color: o.color });
    text(page, value, cols.amount, y, { font: o.strong ? serif : regular, size: o.strong ? 16 : 10, color: o.color, align: "right" });
    y -= o.strong ? 24 : 16;
  };
  y -= 4;
  row("Subtotal", m(q.subtotalMinor));
  if (q.taxMinor > 0) row("Tax", m(q.taxMinor));
  page.drawLine({ start: { x: 330, y: y + 10 }, end: { x: width - M, y: y + 10 }, thickness: 1, color: C.electric });
  y -= 4;
  row(`Total (${q.currency})`, m(q.totalMinor), { strong: true, color: C.navy });
  row(`Deposit to start (${q.depositPct}%, non-refundable)`, m(q.depositMinor));
  row("Balance before final files", m(q.totalMinor - q.depositMinor), { color: C.grey });

  // Notes
  y -= 20;
  text(page, "NOTES", M, y, { font: bold, size: 8, color: C.electric });
  y -= 16;
  const notes = [
    q.revisionLimit != null ? `Includes up to ${q.revisionLimit} revision rounds. Extra rounds are charged at our published rate.` : null,
    q.rush ? "Rush delivery included." : null,
    unpricedNames.length ? `Also requested, priced separately: ${unpricedNames.join(", ")}.` : null,
    "Work starts when the deposit is paid. Deposits are non-refundable.",
    "Ownership of final artwork transfers to you when the balance is paid in full.",
    `This quote is valid until ${dateFmt.format(q.validUntil)}. Full terms: ${siteUrl.replace(/^https?:\/\//, "")}/terms`,
    q.notes ? "PROVISIONAL: some figures use placeholder rates and will be confirmed." : null,
  ].filter(Boolean) as string[];
  for (const n of notes) {
    text(page, `-  ${n}`, M, y, { size: 9, color: C.grey });
    y -= 14;
  }

  // Footer
  page.drawRectangle({ x: 0, y: 0, width, height: 44, color: C.midnight });
  const foot = safe(`${site.name} (${site.altName}) · ${biz.suburb}, ${biz.city} · WhatsApp ${biz.phone} · ${biz.email}`);
  text(page, foot, (width - regular.widthOfTextAtSize(foot, 8)) / 2, 18, { size: 8, color: C.sky });
  return pdf.save();
}
