import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Encrypts small secrets at rest (e.g. 2FA seeds) with a key derived from AUTH_SECRET.
function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set (32+ chars)");
  return createHash("sha256").update(`sbz-secretbox:${s}`).digest();
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function unseal(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  try {
    const [v, iv, tag, body] = sealed.split(".");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Short-lived signed value (e.g. "password OK, waiting for 2FA code"). */
export function signValue(payload: string, ttlMs: number, now = Date.now()): string {
  const exp = now + ttlMs;
  const body = `${payload}.${exp}`;
  const mac = createHmac("sha256", key()).update(`sign:${body}`).digest("base64url");
  return `${Buffer.from(body).toString("base64url")}.${mac}`;
}

export function verifySigned(value: string | undefined, now = Date.now()): string | null {
  if (!value) return null;
  const [b64, mac] = value.split(".");
  if (!b64 || !mac) return null;
  const body = Buffer.from(b64, "base64url").toString();
  const expected = createHmac("sha256", key()).update(`sign:${body}`).digest("base64url");
  if (expected.length !== mac.length || !timingSafeEqual(Buffer.from(expected), Buffer.from(mac))) return null;
  const i = body.lastIndexOf(".");
  if (Number(body.slice(i + 1)) < now) return null;
  return body.slice(0, i);
}
