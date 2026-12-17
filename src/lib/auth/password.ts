import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;
// N=2^15, r=8, p=1: ~50ms per check. Format: scrypt$N$r$p$salt$hash (so the cost can be raised later).
const N = 32768, R = 8, P = 1, LEN = 32;
const MAXMEM = 64 * 1024 * 1024;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password.normalize("NFKC"), salt, LEN, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, salt.toString("base64url"), hash.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) {
    // Same work whether or not the account has a password, so timing reveals nothing.
    await scryptAsync("x", randomBytes(16), LEN, { N, r: R, p: P, maxmem: MAXMEM });
    return false;
  }
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64url");
  const got = await scryptAsync(password.normalize("NFKC"), Buffer.from(salt, "base64url"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM,
  });
  return got.length === expected.length && timingSafeEqual(got, expected);
}

const COMMON = new Set([
  "password", "password1", "password123", "1234567890", "12345678910", "qwertyuiop", "iloveyou12",
  "showbizstudios", "showbiz123", "zimbabwe123", "harare12345", "letmein123", "welcome123", "football123", "admin12345",
]);

/** Returns a friendly error, or null if the password is acceptable. */
export function passwordProblem(password: string, email?: string): string | null {
  if (password.length < 10) return "Use at least 10 characters. A short sentence works well.";
  if (password.length > 200) return "That's too long (200 characters max).";
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return "That password is too common. Try a short sentence you'll remember.";
  if (new Set(password).size < 4) return "Use a few more different characters.";
  const local = email?.split("@")[0].toLowerCase() ?? "";
  if (local.length >= 4 && lower.includes(local)) return "Don't use your email name in your password.";
  return null;
}
