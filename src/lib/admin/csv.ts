/**
 * CSV for accounting software. Cells that start with = + - @ (or tab/CR) are prefixed
 * with ' so Excel / Sheets never run them as formulas (CSV injection).
 */
export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  // BOM so Excel opens UTF-8 correctly; CRLF per RFC 4180
  return "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** 12345 → "123.45" (no currency symbol: accounting imports want plain numbers). */
export const minorToDecimal = (minor: number) => (minor / 100).toFixed(2);
