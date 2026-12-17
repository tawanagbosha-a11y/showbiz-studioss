import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";
import {
  beginTwoFactor, checkSecondFactor, confirmTwoFactor, disableTwoFactor, LOCK_MINUTES, MAX_FAILS, passwordLogin, resetPassword, setPassword,
} from "@/lib/auth/account";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { seal, signValue, unseal, verifySigned } from "@/lib/auth/secretbox";
import { consumeLoginToken, createLoginToken } from "@/lib/auth/tokens";
import { base32Decode, base32Encode, totpCode, verifyTotp } from "@/lib/auth/totp";
import { finalsUnlocked, balanceDue } from "@/lib/portal/billing";
import { sniff } from "@/lib/storage/filetypes";

process.env.AUTH_SECRET ||= "test-secret-test-secret-test-secret-123";
const db = new PrismaClient();
const EMAIL = "auth-test@example.com";
const PW = "kits ready by friday";
let userId = "";

async function cleanup() {
  await db.client.deleteMany({ where: { email: EMAIL } });
  await db.user.deleteMany({ where: { email: EMAIL } });
}

beforeAll(cleanup);
beforeEach(async () => {
  await cleanup();
  const u = await db.user.create({ data: { email: EMAIL, role: "CLIENT", passwordHash: await hashPassword(PW) } });
  await db.client.create({ data: { clientId: "TEST-AUTH-1", userId: u.id, name: "Auth Test", industry: "CORPORATE", email: EMAIL, country: "ZW" } });
  userId = u.id;
});
afterAll(async () => { await cleanup(); await db.$disconnect(); });

describe("passwords", () => {
  it("are hashed (scrypt, salted) and verified", async () => {
    const a = await hashPassword(PW), b = await hashPassword(PW);
    expect(a).not.toContain(PW);
    expect(a).not.toBe(b); // different salt each time
    expect(await verifyPassword(PW, a)).toBe(true);
    expect(await verifyPassword("kits ready by Friday", a)).toBe(false);
    expect(await verifyPassword(PW, null)).toBe(false);
  });

  it("weak ones get a friendly reason", () => {
    expect(passwordProblem("short")).toMatch(/10 characters/);
    expect(passwordProblem("password123")).toMatch(/common/);
    expect(passwordProblem("aaaaaaaaaaaa")).toMatch(/different/);
    expect(passwordProblem("rudo.moyo.2026", "rudo.moyo@example.com")).toMatch(/email/);
    expect(passwordProblem(PW)).toBeNull();
  });
});

describe("password sign-in", () => {
  it("works with the right password, any email case", async () => {
    expect(await passwordLogin(db, "Auth-Test@Example.com", PW)).toEqual({ ok: true, userId, needs2fa: false });
  });

  it("gives the same message for a wrong password and an unknown email", async () => {
    const wrong = await passwordLogin(db, EMAIL, "nope nope nope");
    const unknown = await passwordLogin(db, "nobody@example.com", "nope nope nope");
    expect(wrong.ok || unknown.ok).toBe(false);
    expect((wrong as { error: string }).error).toBe((unknown as { error: string }).error);
  });

  it(`locks for ${LOCK_MINUTES} minutes after ${MAX_FAILS} wrong tries, even for the right password`, async () => {
    const now = new Date();
    for (let i = 0; i < MAX_FAILS; i++) await passwordLogin(db, EMAIL, `wrong ${i} attempt`, now);
    const locked = await passwordLogin(db, EMAIL, PW, now);
    expect(locked.ok).toBe(false);
    expect((locked as { error: string }).error).toMatch(/paused for 15 minutes/);
    const later = await passwordLogin(db, EMAIL, PW, new Date(now.getTime() + (LOCK_MINUTES + 1) * 60_000));
    expect(later.ok).toBe(true);
  });

  it("changing a password needs the current one", async () => {
    expect((await setPassword(db, userId, "brand new password!", "wrong one")).ok).toBe(false);
    expect((await setPassword(db, userId, "brand new password!", PW)).ok).toBe(true);
    expect((await passwordLogin(db, EMAIL, "brand new password!")).ok).toBe(true);
  });
});

describe("password reset links", () => {
  it("a reset link resets once and signs out every device", async () => {
    await db.session.create({ data: { tokenHash: "x".repeat(64), userId, expiresAt: new Date(Date.now() + 864e5) } });
    const token = await createLoginToken(db, userId, "RESET");
    expect(await consumeLoginToken(db, token, new Date(), ["RESET"])).toBe(userId);
    expect((await resetPassword(db, userId, "a whole new sentence")).ok).toBe(true);
    expect(await db.session.count({ where: { userId } })).toBe(0);
    expect(await consumeLoginToken(db, token, new Date(), ["RESET"])).toBeNull();
  });

  it("sign-in links can't reset passwords, and reset links can't sign in", async () => {
    const login = await createLoginToken(db, userId, "LOGIN");
    const reset = await createLoginToken(db, userId, "RESET");
    expect(await consumeLoginToken(db, login, new Date(), ["RESET"])).toBeNull();
    expect(await consumeLoginToken(db, reset)).toBeNull(); // default = WELCOME/LOGIN only
  });

  it("expire after 30 minutes", async () => {
    const token = await createLoginToken(db, userId, "RESET", new Date(Date.now() - 31 * 60_000));
    expect(await consumeLoginToken(db, token, new Date(), ["RESET"])).toBeNull();
  });
});

describe("two-step sign-in (2FA)", () => {
  it("matches the RFC 6238 test vector", () => {
    const secret = base32Encode(Buffer.from("12345678901234567890"));
    expect(totpCode(secret, 59_000, 30, 8)).toBe("94287082");
    expect(totpCode(secret, 1111111109_000, 30, 8)).toBe("07081804");
    expect(base32Decode(secret).toString()).toBe("12345678901234567890");
  });

  it("set up → stored encrypted → required at sign-in → codes and backup codes work once", async () => {
    const setup = (await beginTwoFactor(db, userId))!;
    const stored = (await db.user.findUniqueOrThrow({ where: { id: userId } })).twoFactorSecret!;
    expect(stored).not.toContain(setup.secret); // encrypted at rest
    expect(unseal(stored)).toBe(setup.secret);
    expect((await confirmTwoFactor(db, userId, "000000")).ok).toBe(false);
    const done = await confirmTwoFactor(db, userId, totpCode(setup.secret));
    expect(done.ok).toBe(true);
    const codes = (done as { recoveryCodes: string[] }).recoveryCodes;
    expect(codes).toHaveLength(10);

    expect(await passwordLogin(db, EMAIL, PW)).toMatchObject({ ok: true, needs2fa: true });
    expect((await checkSecondFactor(db, userId, "123456")).ok).toBe(false);
    expect(await checkSecondFactor(db, userId, totpCode(setup.secret))).toEqual({ ok: true, usedRecovery: false });
    expect(await checkSecondFactor(db, userId, codes[0].toUpperCase())).toEqual({ ok: true, usedRecovery: true });
    expect((await checkSecondFactor(db, userId, codes[0])).ok).toBe(false); // backup code spent
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).recoveryCodeHashes).toHaveLength(9);

    expect((await disableTwoFactor(db, userId, "999999")).ok).toBe(false);
    expect((await disableTwoFactor(db, userId, codes[1])).ok).toBe(true);
    expect(await passwordLogin(db, EMAIL, PW)).toMatchObject({ ok: true, needs2fa: false });
  });

  it("accepts codes from 30 seconds either side (phone clock drift), not 90", () => {
    const s = base32Encode(Buffer.from("abcdefghijabcdefghij"));
    const t = 1_800_000_000_000;
    expect(verifyTotp(s, totpCode(s, t - 30_000), t)).toBe(true);
    expect(verifyTotp(s, totpCode(s, t + 30_000), t)).toBe(true);
    expect(verifyTotp(s, totpCode(s, t - 90_000), t)).toBe(false);
  });
});

describe("signed values and encryption", () => {
  it("rejects tampering and expiry", () => {
    const v = signValue("user123:password", 60_000, 1_000);
    expect(verifySigned(v, 2_000)).toBe("user123:password");
    expect(verifySigned(v, 70_000)).toBeNull();
    const [body, mac] = v.split(".");
    const forged = Buffer.from(Buffer.from(body, "base64url").toString().replace("user123", "admin01")).toString("base64url");
    expect(verifySigned(`${forged}.${mac}`, 2_000)).toBeNull();
    expect(unseal(seal("hello"))).toBe("hello");
    expect(unseal(seal("hello").slice(0, -2) + "AA")).toBeNull();
  });
});

describe("billing rules", () => {
  const inv = (type: "DEPOSIT" | "BALANCE", status: "SENT" | "PAID" | "VOID" | "DRAFT", paid = 0) => ({
    id: type, type, status, amountMinor: 25000, taxMinor: 0, currency: "USD",
    payments: paid ? [{ status: "SUCCEEDED" as const, amountMinor: paid }] : [],
  });
  it("finals unlock only when a balance invoice exists and everything is paid", () => {
    expect(finalsUnlocked("DELIVERED", [inv("DEPOSIT", "PAID")])).toBe(false); // no balance invoice yet
    expect(finalsUnlocked("DELIVERED", [inv("DEPOSIT", "PAID"), inv("BALANCE", "SENT", 10000)])).toBe(false); // part-paid
    expect(finalsUnlocked("DELIVERED", [inv("DEPOSIT", "PAID"), inv("BALANCE", "SENT", 25000)])).toBe(true);
    expect(finalsUnlocked("DELIVERED", [inv("DEPOSIT", "SENT"), inv("BALANCE", "PAID")])).toBe(false); // deposit still owed
    expect(finalsUnlocked("PAID", [])).toBe(true); // studio marked paid (e.g. cash)
  });
  it("drafts and voided invoices don't count towards the balance", () => {
    expect(balanceDue([inv("DEPOSIT", "DRAFT"), inv("BALANCE", "VOID"), inv("BALANCE", "SENT", 5000)])).toEqual({ USD: 20000 });
  });
});

describe("upload type checks", () => {
  it("trusts the bytes, not the name", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
    const pdf = new TextEncoder().encode("%PDF-1.7 ...");
    expect(sniff(png, "logo.PNG")?.mime).toBe("image/png");
    expect(sniff(pdf, "brand.ai")?.mime).toBe("application/pdf");
    expect(sniff(png, "logo.pdf")).toBeNull(); // name and content disagree
    expect(sniff(new TextEncoder().encode("<html><script>"), "page.html")).toBeNull();
    expect(sniff(new TextEncoder().encode("plain notes"), "notes.txt")?.mime).toBe("text/plain");
  });
});
