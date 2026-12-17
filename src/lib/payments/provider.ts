/**
 * One interface for every payment provider. Paynow (Zimbabwe) is the first;
 * Pesepay, PayFast/Paystack (South Africa) or Stripe can be added as another
 * implementation without touching invoices, receipts or the portal.
 * We never see or store card details: cards are typed on the provider's own page.
 */
export type ProviderStatus = "paid" | "pending" | "failed";

export type CheckoutInput = {
  reference: string; // ours, comes back in the webhook
  amountMinor: number; // total charged, fee included
  currency: string;
  description: string;
  email: string;
  returnUrl: string; // browser comes back here
  resultUrl: string; // provider's server calls this (webhook)
};

export type ProviderResult = {
  reference: string;
  status: ProviderStatus;
  rawStatus: string;
  amountMinor: number;
  providerRef: string | null;
  pollUrl: string | null;
};

export interface PaymentProvider {
  readonly name: string;
  readonly currencies: string[];
  /** Hosted page (cards and every other method the provider offers). */
  startCheckout(i: CheckoutInput): Promise<{ redirectUrl: string; pollUrl: string }>;
  /** Mobile money: the client approves on their phone (USSD/PIN prompt). */
  startMobile(i: CheckoutInput & { phone: string; method: "ecocash" | "onemoney" }): Promise<{ instructions: string; pollUrl: string }>;
  /** Ask the provider for the current status. */
  check(pollUrl: string): Promise<ProviderResult>;
  /** Verify and read a webhook body. Returns null if the signature is wrong. */
  parseWebhook(body: string): ProviderResult | null;
}

export class ProviderError extends Error {}
