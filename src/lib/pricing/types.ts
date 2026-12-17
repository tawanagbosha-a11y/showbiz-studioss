// Shared by the browser (live preview) and the server (the only price that counts).
export type RateKind = "BASE" | "PACKAGE" | "ADDON" | "RUSH_FEE" | "EXTRA_REVISION";

export type PricingRate = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  kind: RateKind;
  serviceSlug: string | null;
  priceUsdMinor: number; // flat price in US cents
  percentBps: number | null; // or a % of the flat subtotal (2500 = 25%)
  allowQuantity: boolean;
  maxQuantity: number;
  revisionLimit: number | null;
  isPlaceholder: boolean;
  priceIsFrom?: boolean;
};

export type CurrencyInfo = { rate: number; placeholder: boolean }; // 1 USD = rate
export type TaxInfo = { name: string; rateBps: number };

export type PricingConfig = {
  rates: PricingRate[]; // active rates only
  depositPercent: number;
  quoteValidityDays: number;
  currencies: Record<string, CurrencyInfo>;
  countryCurrency: Record<string, string>;
  taxByCountry: Record<string, TaxInfo>;
};

export type Selection = {
  items: { code: string; quantity: number }[];
  rush: boolean;
  country: string; // ISO alpha-2, "ZZ" for other
  currency: string; // ISO 4217
};

export type QuoteLine = {
  rateId: string;
  code: string;
  kind: RateKind;
  description: string;
  quantity: number;
  unitMinor: number; // in quote currency
  totalMinor: number; // in quote currency
};

export type QuoteCalculation = {
  currency: string;
  fxRate: number;
  lines: QuoteLine[];
  subtotalMinor: number;
  taxName: string | null;
  taxBps: number;
  taxMinor: number;
  totalMinor: number;
  depositPercent: number;
  depositMinor: number;
  balanceMinor: number;
  revisionLimit: number | null;
  validityDays: number;
  usesPlaceholders: boolean; // any placeholder price or exchange rate involved
};
