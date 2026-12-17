import type { PrismaClient } from "@prisma/client";

/** currencies setting: units of currency per 1 USD, e.g. { ZAR: { rate: 18.5 } }. */
export type FxTable = Record<string, { rate: number; placeholder?: boolean }>;

export async function loadFx(db: PrismaClient): Promise<FxTable> {
  const row = await db.setting.findUnique({ where: { key: "currencies" } });
  const fx = { ...((row?.value ?? {}) as FxTable) };
  fx.USD = { rate: 1, placeholder: false };
  return fx;
}

/** Converts minor units to USD minor units for reports. Unknown currency → null (shown separately). */
export function toUsdMinor(minor: number, currency: string, fx: FxTable): number | null {
  const r = fx[currency]?.rate;
  if (!r || r <= 0) return null;
  return Math.round(minor / r);
}

export const fxIsPlaceholder = (fx: FxTable, currencies: string[]) => currencies.some((c) => c !== "USD" && fx[c]?.placeholder !== false);
