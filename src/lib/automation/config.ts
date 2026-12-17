import type { PrismaClient } from "@prisma/client";
import { z } from "zod";

/**
 * Which automations run, and when. Editable in Admin > Automation (settings key "automation").
 * Every switch defaults to ON; nothing here costs money.
 */
export const AUTOMATIONS = {
  enquiryReply: "New enquiry: auto-reply to the client + notify the studio",
  quoteReminders: "Quote sent: reminders, then expire it",
  quoteAccepted: "Quote accepted: project + deposit invoice + payment link",
  depositPaid: "Deposit paid: open the brief, tell the client and the studio",
  stageUpdates: "Stage changes: tell the client",
  revisionOffer: "Revision limit reached: offer a paid extra round",
  delivered: "Delivered: final invoice, then ask for a review",
  invoiceReminders: "Overdue invoice: 3 polite reminders",
  weeklyDigest: "Weekly digest to the studio",
} as const;
export type AutomationKey = keyof typeof AUTOMATIONS;

const days = (max: number) => z.array(z.coerce.number().int().min(0).max(max)).max(5);

export const automationSchema = z.object({
  enabled: z.record(z.string(), z.boolean()).default({}),
  quoteReminderDays: days(60).default([2, 5]), // after the quote is sent
  invoiceReminderDays: days(90).default([1, 7, 14]), // after the due date (3 steps)
  reviewDelayDays: z.coerce.number().int().min(0).max(60).default(7),
  digestWeekday: z.coerce.number().int().min(0).max(6).default(1), // 1 = Monday
  digestHour: z.coerce.number().int().min(0).max(23).default(8), // Harare time
});
export type AutomationConfig = z.infer<typeof automationSchema> & { on: (k: AutomationKey) => boolean };

export async function loadAutomation(db: PrismaClient): Promise<AutomationConfig> {
  const row = await db.setting.findUnique({ where: { key: "automation" } });
  const parsed = automationSchema.safeParse(row?.value ?? {});
  const cfg = parsed.success ? parsed.data : automationSchema.parse({});
  return { ...cfg, on: (k) => cfg.enabled[k] !== false };
}

export const HARARE_UTC_OFFSET_HOURS = 2; // Zimbabwe: UTC+2 all year, no daylight saving
export const DAY_MS = 86_400_000;
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY_MS);

/** Next weekday/hour in Harare time, strictly after `now`. */
export function nextWeekly(now: Date, weekday: number, hour: number): Date {
  const H = HARARE_UTC_OFFSET_HOURS * 3600_000;
  const local = new Date(now.getTime() + H); // Harare wall clock, read with getUTC*
  const delta = (weekday - local.getUTCDay() + 7) % 7;
  // That weekday at `hour` Harare time, converted back to UTC
  let at = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + delta, hour) - H);
  if (at.getTime() <= now.getTime()) at = addDays(at, 7);
  return at;
}
