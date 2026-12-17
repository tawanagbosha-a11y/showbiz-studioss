import { createHash, randomBytes } from "node:crypto";
import type { LoginTokenPurpose, Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

export const newToken = () => randomBytes(32).toString("base64url"); // 256 bits
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export const LINK_LIFETIME: Record<LoginTokenPurpose, number> = {
  WELCOME: 7 * 24 * 60 * 60 * 1000, // 7 days: welcome email may sit unread
  LOGIN: 20 * 60 * 1000, // 20 minutes
  RESET: 30 * 60 * 1000, // 30 minutes
  ADMIN_SETUP: 24 * 60 * 60 * 1000, // 24 hours
};

/** Creates a one-time link token. Returns the raw token (goes in the email); only its hash is stored. */
export async function createLoginToken(db: Tx, userId: string, purpose: LoginTokenPurpose, now = new Date()) {
  const token = newToken();
  await db.loginToken.create({
    data: { tokenHash: hashToken(token), userId, purpose, expiresAt: new Date(now.getTime() + LINK_LIFETIME[purpose]) },
  });
  return token;
}

/**
 * Uses a link token exactly once. Atomic: of two simultaneous clicks, only one succeeds.
 * Returns the userId, or null if the token is unknown, used or expired.
 */
export async function consumeLoginToken(
  db: PrismaClient, token: string, now = new Date(), purposes: LoginTokenPurpose[] = ["WELCOME", "LOGIN"],
): Promise<string | null> {
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const hash = hashToken(token);
  const { count } = await db.loginToken.updateMany({
    where: { tokenHash: hash, usedAt: null, expiresAt: { gt: now }, purpose: { in: purposes } },
    data: { usedAt: now },
  });
  if (count !== 1) return null;
  const row = await db.loginToken.findUnique({ where: { tokenHash: hash }, select: { userId: true } });
  return row?.userId ?? null;
}
