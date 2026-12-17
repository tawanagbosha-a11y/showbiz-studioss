import type { PrismaClient } from "@prisma/client";
import { hashPassword, passwordProblem, verifyPassword } from "./password";
import { seal, unseal } from "./secretbox";
import { hashRecoveryCode, newRecoveryCodes, newTotpSecret, otpauthUrl, verifyTotp } from "./totp";

// Sign-in rules. Pure database logic (no cookies), so it can be tested directly.
export const MAX_FAILS = 5;
export const LOCK_MINUTES = 15;
const GENERIC = "That email and password don't match. Check them, or sign in with an email link.";

type Fail = { ok: false; error: string };

async function recordFailure(db: PrismaClient, userId: string, now: Date) {
  const u = await db.user.update({ where: { id: userId }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
  if (u.failedLogins >= MAX_FAILS) {
    await db.user.update({ where: { id: userId }, data: { lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000), failedLogins: 0 } });
  }
}

const lockedMessage = (until: Date, now: Date) =>
  `Too many tries. For your safety, sign-in is paused for ${Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 60_000))} minutes. You can still use "Forgot password".`;

/** Step 1: email + password. Says nothing about whether the email exists. */
export async function passwordLogin(
  db: PrismaClient, emailRaw: string, password: string, now = new Date(), role: "CLIENT" | "ADMIN" = "CLIENT",
): Promise<{ ok: true; userId: string; needs2fa: boolean } | Fail> {
  const email = emailRaw.trim().toLowerCase();
  const user = await db.user.findUnique({ where: { email }, include: { client: { select: { id: true } } } });
  const usable = user && !user.deletedAt && user.role === role && (role === "ADMIN" || user.client);
  if (usable && user.lockedUntil && user.lockedUntil > now) {
    await verifyPassword(password, null); // keep timing the same
    return { ok: false, error: lockedMessage(user.lockedUntil, now) };
  }
  const good = await verifyPassword(password, usable ? user.passwordHash : null);
  if (!usable || !good) {
    if (usable) await recordFailure(db, user.id, now);
    return { ok: false, error: GENERIC };
  }
  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  return { ok: true, userId: user.id, needs2fa: !!user.twoFactorEnabledAt };
}

/** Step 2 (only if 2FA is on): a 6-digit code from the app, or a one-time backup code. */
export async function checkSecondFactor(db: PrismaClient, userId: string, code: string, now = new Date()): Promise<{ ok: true; usedRecovery: boolean } | Fail> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt || !user.twoFactorEnabledAt) return { ok: false, error: "Please sign in again." };
  if (user.lockedUntil && user.lockedUntil > now) return { ok: false, error: lockedMessage(user.lockedUntil, now) };
  const secret = unseal(user.twoFactorSecret);
  const clean = code.trim();
  if (secret && /^\d{3}\s?\d{3}$/.test(clean) && verifyTotp(secret, clean, now.getTime())) {
    await db.user.update({ where: { id: userId }, data: { failedLogins: 0 } });
    return { ok: true, usedRecovery: false };
  }
  const h = hashRecoveryCode(clean);
  if (clean.length >= 8 && user.recoveryCodeHashes.includes(h)) {
    // Remove the used backup code. Conditional update, so it can't be used twice at once.
    const { count } = await db.user.updateMany({
      where: { id: userId, recoveryCodeHashes: { has: h } },
      data: { recoveryCodeHashes: user.recoveryCodeHashes.filter((x) => x !== h), failedLogins: 0 },
    });
    if (count === 1) return { ok: true, usedRecovery: true };
  }
  await recordFailure(db, userId, now);
  return { ok: false, error: "That code didn't work. Codes change every 30 seconds; try the newest one." };
}

/** Set or change a password. Changing an existing password needs the current one. */
export async function setPassword(db: PrismaClient, userId: string, next: string, current?: string): Promise<{ ok: true } | Fail> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return { ok: false, error: "Please sign in again." };
  if (user.passwordHash && !(await verifyPassword(current ?? "", user.passwordHash))) return { ok: false, error: "Your current password isn't right." };
  const problem = passwordProblem(next, user.email);
  if (problem) return { ok: false, error: problem };
  await db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null } });
  return { ok: true };
}

/** After a reset link is used: new password, and every other device is signed out. */
export async function resetPassword(db: PrismaClient, userId: string, next: string): Promise<{ ok: true } | Fail> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return { ok: false, error: "This link isn't valid any more." };
  const problem = passwordProblem(next, user.email);
  if (problem) return { ok: false, error: problem };
  await db.$transaction([
    db.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null } }),
    db.session.deleteMany({ where: { userId } }),
  ]);
  return { ok: true };
}

/** 2FA setup, part 1: a new secret (stored encrypted, not active yet). */
export async function beginTwoFactor(db: PrismaClient, userId: string) {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.twoFactorEnabledAt) return null;
  const secret = newTotpSecret();
  await db.user.update({ where: { id: userId }, data: { twoFactorSecret: seal(secret) } });
  return { secret, url: otpauthUrl(secret, user.email) };
}

/** 2FA setup, part 2: confirm with a code. Returns the backup codes (shown once). */
export async function confirmTwoFactor(db: PrismaClient, userId: string, code: string, now = new Date()): Promise<{ ok: true; recoveryCodes: string[] } | Fail> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const secret = unseal(user.twoFactorSecret);
  if (user.twoFactorEnabledAt) return { ok: false, error: "Two-step sign-in is already on." };
  if (!secret || !verifyTotp(secret, code, now.getTime())) return { ok: false, error: "That code didn't match. Check your phone's clock is set automatically, and try the newest code." };
  const codes = newRecoveryCodes();
  await db.user.update({ where: { id: userId }, data: { twoFactorEnabledAt: now, recoveryCodeHashes: codes.map(hashRecoveryCode) } });
  return { ok: true, recoveryCodes: codes };
}

/** Turning 2FA off needs a current code (or backup code). */
export async function disableTwoFactor(db: PrismaClient, userId: string, code: string): Promise<{ ok: true } | Fail> {
  const check = await checkSecondFactor(db, userId, code);
  if (!check.ok) return check;
  await db.user.update({ where: { id: userId }, data: { twoFactorEnabledAt: null, twoFactorSecret: null, recoveryCodeHashes: [] } });
  return { ok: true };
}
