/** Format integer minor units (cents) for display. Locale-aware, any ISO currency. */
export function formatMoney(minor: number, currency = "USD", locale = "en-ZW"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}
