import { createHash, timingSafeEqual } from "node:crypto";
import { ProviderError, type CheckoutInput, type PaymentProvider, type ProviderResult, type ProviderStatus } from "./provider";

/**
 * Paynow (paynow.co.zw): EcoCash, OneMoney, and local + international Visa/Mastercard.
 * Protocol: form-encoded POSTs; every message carries `hash` = SHA512(all values in order + integration key), upper-case hex.
 * Env: PAYNOW_INTEGRATION_ID, PAYNOW_INTEGRATION_KEY (secret), PAYNOW_CURRENCY (one per integration, default USD),
 *      PAYNOW_AUTH_EMAIL (test mode only: your Paynow login email), PAYNOW_BASE_URL (tests only).
 */
export type PaynowConfig = { id: string; key: string; currency: string; baseUrl: string; authEmail?: string };

export function paynowConfigFromEnv(env = process.env): PaynowConfig | null {
  const id = env.PAYNOW_INTEGRATION_ID?.trim();
  const key = env.PAYNOW_INTEGRATION_KEY?.trim();
  if (!id || !key) return null;
  return {
    id, key,
    currency: (env.PAYNOW_CURRENCY || "USD").toUpperCase(),
    baseUrl: (env.PAYNOW_BASE_URL || "https://www.paynow.co.zw").replace(/\/$/, ""),
    authEmail: env.PAYNOW_AUTH_EMAIL?.trim() || undefined,
  };
}

export function paynowHash(values: [string, string][], key: string) {
  const joined = values.filter(([k]) => k.toLowerCase() !== "hash").map(([, v]) => v).join("") + key;
  return createHash("sha512").update(joined, "utf8").digest("hex").toUpperCase();
}

/** Parse a Paynow reply and check its hash. */
export function parsePaynow(body: string, key: string): Map<string, string> | null {
  const pairs = [...new URLSearchParams(body.trim()).entries()];
  const map = new Map(pairs.map(([k, v]) => [k.toLowerCase(), v]));
  const given = map.get("hash");
  if (!given) return null;
  const want = paynowHash(pairs, key);
  const a = Buffer.from(given.toUpperCase()), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b) ? map : null;
}

const PAID = ["paid", "awaiting delivery", "delivered"];
const FAILED = ["cancelled", "failed", "disputed", "refunded"];
export const paynowStatus = (s: string): ProviderStatus => {
  const v = s.trim().toLowerCase();
  return PAID.includes(v) ? "paid" : FAILED.includes(v) ? "failed" : "pending";
};

const money = (minor: number) => (minor / 100).toFixed(2);
const toMinor = (v: string | undefined) => Math.round(Number(v ?? "0") * 100);

export function createPaynow(cfg: PaynowConfig, fetchImpl: typeof fetch = fetch): PaymentProvider {
  const base = new URL(cfg.baseUrl);

  async function post(url: string, fields: [string, string][]) {
    const signed: [string, string][] = [...fields, ["hash", paynowHash(fields, cfg.key)]];
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(signed).toString(),
      signal: AbortSignal.timeout(20_000),
    });
    const text = await res.text();
    if (!res.ok) throw new ProviderError(`Paynow HTTP ${res.status}`);
    const plain = new Map([...new URLSearchParams(text.trim()).entries()].map(([k, v]) => [k.toLowerCase(), v]));
    if ((plain.get("status") ?? "").toLowerCase() === "error") throw new ProviderError(`Paynow: ${plain.get("error") ?? "unknown error"}`);
    const map = parsePaynow(text, cfg.key);
    if (!map) throw new ProviderError("Paynow reply failed its signature check");
    return map;
  }

  const common = (i: CheckoutInput): [string, string][] => {
    if (i.currency !== cfg.currency) throw new ProviderError(`This Paynow account takes ${cfg.currency} only.`);
    return [
      ["resulturl", i.resultUrl], ["returnurl", i.returnUrl], ["reference", i.reference],
      ["amount", money(i.amountMinor)], ["id", cfg.id], ["additionalinfo", i.description.slice(0, 120)],
      ["authemail", cfg.authEmail ?? i.email],
    ];
  };

  /** Only ever call Paynow's own host (a poll URL can't send our server elsewhere). */
  const ownHost = (url: string) => {
    const u = new URL(url);
    if (u.host !== base.host || u.protocol !== base.protocol) throw new ProviderError("Unexpected poll URL host");
    return u.toString();
  };

  const toResult = (m: Map<string, string>): ProviderResult => ({
    reference: m.get("reference") ?? "",
    rawStatus: m.get("status") ?? "",
    status: paynowStatus(m.get("status") ?? ""),
    amountMinor: toMinor(m.get("amount")),
    providerRef: m.get("paynowreference") || null,
    pollUrl: m.get("pollurl") || null,
  });

  return {
    name: "paynow",
    currencies: [cfg.currency],
    async startCheckout(i) {
      const m = await post(`${cfg.baseUrl}/interface/initiatetransaction`, [...common(i), ["status", "Message"]]);
      const redirectUrl = m.get("browserurl"), pollUrl = m.get("pollurl");
      if (!redirectUrl || !pollUrl) throw new ProviderError("Paynow didn't return a payment page");
      return { redirectUrl, pollUrl: ownHost(pollUrl) };
    },
    async startMobile(i) {
      const m = await post(`${cfg.baseUrl}/interface/remotetransaction`, [...common(i), ["phone", i.phone], ["method", i.method], ["status", "Message"]]);
      const pollUrl = m.get("pollurl");
      if (!pollUrl) throw new ProviderError("Paynow didn't start the mobile payment");
      return { instructions: m.get("instructions") ?? "Check your phone and enter your PIN to approve the payment.", pollUrl: ownHost(pollUrl) };
    },
    async check(pollUrl) {
      const res = await fetchImpl(ownHost(pollUrl), { method: "POST", signal: AbortSignal.timeout(20_000) });
      const text = await res.text();
      const m = parsePaynow(text, cfg.key);
      if (!m) throw new ProviderError("Paynow status failed its signature check");
      return toResult(m);
    },
    parseWebhook(body) {
      const m = parsePaynow(body, cfg.key);
      return m ? toResult(m) : null;
    },
  };
}
