import type { PrismaClient } from "@prisma/client";
import { z } from "zod";

/**
 * Online payment fees, editable in Admin > Rates ("Online payment fees").
 * The client pays the fee on top, so the studio still receives the full invoice amount.
 * Defaults are Paynow's published rates; check them against your merchant agreement.
 */
const fee = z.object({
  bps: z.coerce.number().int().min(0, "Fee rate can't be negative.").max(2000, "Fee rate can't be over 20%."), // 250 = 2.5%
  fixedMinor: z.coerce.number().int().min(0, "Fixed fee can't be negative.").max(10_000, "Fixed fee can't be over 100."), // in the payment currency, 50 = 50c
});
export const paymentSettingsSchema = z.object({
  clientPaysFee: z.boolean().default(true),
  mobile: fee.default({ bps: 250, fixedMinor: 0 }), // EcoCash, OneMoney
  card: fee.default({ bps: 350, fixedMinor: 50 }), // Visa, Mastercard
});
export type PaymentSettings = z.infer<typeof paymentSettingsSchema>;
export type OnlineKind = "mobile" | "card";

export async function loadPaymentSettings(db: PrismaClient): Promise<PaymentSettings> {
  const row = await db.setting.findUnique({ where: { key: "payments" } });
  const parsed = paymentSettingsSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : paymentSettingsSchema.parse({});
}

/**
 * What the client is charged so that, after the provider takes its cut, the studio nets `due`.
 * total = (due + fixed) / (1 − rate), rounded up to the cent.
 */
export function withFee(dueMinor: number, s: PaymentSettings, kind: OnlineKind) {
  if (!s.clientPaysFee || dueMinor <= 0) return { totalMinor: dueMinor, feeMinor: 0 };
  const { bps, fixedMinor } = s[kind];
  const totalMinor = Math.ceil((dueMinor + fixedMinor) / (1 - bps / 10_000));
  return { totalMinor, feeMinor: totalMinor - dueMinor };
}
