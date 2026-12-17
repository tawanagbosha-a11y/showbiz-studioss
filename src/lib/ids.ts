import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

export const SEQUENCE_PREFIX = {
  client: "SBZ",
  quote: "Q",
  project: "P",
  invoice: "INV",
  receipt: "RCT",
} as const;

export type SequenceScope = keyof typeof SEQUENCE_PREFIX;

/** SBZ-2026-0001. Pads to 4 digits, grows naturally past 9999. */
export function formatSequenceId(scope: SequenceScope, year: number, value: number): string {
  return `${SEQUENCE_PREFIX[scope]}-${year}-${String(value).padStart(4, "0")}`;
}

/**
 * Race-condition safe: a single atomic INSERT ... ON CONFLICT DO UPDATE ... RETURNING.
 * Postgres row-locks the counter, so two simultaneous calls can never get the same number.
 * Call it inside the same transaction that creates the record: if that transaction
 * rolls back, the counter rolls back too, so numbers stay sequential with no gaps.
 */
export async function nextSequenceId(
  tx: Tx,
  scope: SequenceScope,
  now: Date = new Date(),
): Promise<string> {
  const year = now.getUTCFullYear();
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO sequence_counters (scope, year, value)
    VALUES (${scope}, ${year}, 1)
    ON CONFLICT (scope, year) DO UPDATE SET value = sequence_counters.value + 1
    RETURNING value
  `;
  return formatSequenceId(scope, year, Number(rows[0].value));
}

export const nextClientId = (tx: Tx, now?: Date) => nextSequenceId(tx, "client", now);
