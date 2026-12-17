// Country calling codes for the countries we serve. Extend as we expand.
export const CALLING_CODES: Record<string, string> = {
  ZW: "263", ZA: "27", BW: "267", ZM: "260", NA: "264", MZ: "258",
  KE: "254", NG: "234", GH: "233", AO: "244", MW: "265", TZ: "255", UG: "256",
  GB: "44", US: "1",
};

/**
 * Normalise to E.164 (+263771234567) so "077 123 4567" from Zimbabwe and
 * "+263 77 123 4567" match when we look for duplicate clients.
 * Returns null if it can't be made into a plausible number.
 */
export function normalizePhone(raw: string | null | undefined, country?: string | null): string | null {
  if (!raw) return null;
  let d = raw.trim().replace(/[\s().-]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  if (!d.startsWith("+")) {
    const cc = country ? CALLING_CODES[country.toUpperCase()] : undefined;
    if (d.startsWith("0") && cc) d = `+${cc}${d.slice(1)}`;
    else if (cc && d.startsWith(cc)) d = `+${d}`;
    else return null; // local number with unknown country: can't be sure
  }
  return /^\+[1-9]\d{6,14}$/.test(d) ? d : null;
}
