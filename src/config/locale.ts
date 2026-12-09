// Multi-country / currency / language from day one. Extend these lists; nothing else assumes one country.
export const BASE_CURRENCY = "USD";
export const SUPPORTED_CURRENCIES = ["USD", "ZAR", "BWP", "ZMW", "NAD", "ZWG", "MZN"] as const;
export const SUPPORTED_LOCALES = ["en"] as const; // pt, fr planned (Phase 3)
export const DEFAULT_LOCALE = "en";
export const LAUNCH_COUNTRIES = ["ZW", "ZA", "BW", "ZM", "NA", "MZ"] as const;
