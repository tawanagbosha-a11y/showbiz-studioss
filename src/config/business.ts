import { site } from "./site";

/**
 * Business details editable in Admin > Settings. The values in site.ts are the defaults;
 * whatever is saved in the database (settings key "business") overrides them.
 * Safe to import anywhere (browser too): no database code here.
 */
export type Business = {
  phone: string; // +263784948555
  whatsapp: string; // digits only, international: 263784948555
  whatsappMessage: string;
  email: string;
  street: string;
  suburb: string;
  city: string;
  country: string;
  countryCode: string;
  socials: string;
  businessRegistration: string;
  taxNumber: string;
  paymentInstructions: string; // shown on invoices and the billing page
};

export const DEFAULT_BUSINESS: Business = {
  phone: site.phone,
  whatsapp: site.whatsapp,
  whatsappMessage: site.whatsappMessage,
  email: site.email,
  street: site.address.street,
  suburb: site.address.suburb,
  city: site.address.city,
  country: site.address.country,
  countryCode: site.address.countryCode,
  socials: site.socials,
  businessRegistration: site.businessRegistration,
  taxNumber: "[TAX_NUMBER]",
  paymentInstructions: "",
};

/** Anything still written as [LIKE_THIS] is a placeholder waiting for the real value. */
export const isPlaceholder = (v: string | null | undefined) => !v || /^\[.*\]$/.test(v.trim());

export const waLink = (b: Pick<Business, "whatsapp" | "whatsappMessage">, message?: string) =>
  `https://wa.me/${b.whatsapp}?text=${encodeURIComponent(message ?? b.whatsappMessage)}`;

export const addressLine = (b: Business) =>
  [isPlaceholder(b.street) ? null : b.street, b.suburb, b.city, b.country].filter(Boolean).join(", ");

// ---------- Editable email wording ----------

export type EmailTemplateKey = "welcome" | "loginLink" | "resetPassword" | "invoice" | "studioReply";
export type EmailTemplateText = { subject: string; intro: string };

/** {name}, {clientId}, {number}, {amount}, {project} are filled in when the email is sent. */
export const DEFAULT_EMAIL_TEXT: Record<EmailTemplateKey, EmailTemplateText & { label: string; vars: string }> = {
  welcome: { label: "Welcome (new client)", vars: "{name} {clientId}", subject: "Welcome to Showbiz Studios: your client ID is {clientId}", intro: "Hi {name}, thanks for choosing Showbiz Studios. Your client ID is below: quote it whenever you contact us." },
  loginLink: { label: "Sign-in link", vars: "{name}", subject: "Your Showbiz Studios sign-in link", intro: "Hi {name}, use the button below to sign in." },
  resetPassword: { label: "Password reset", vars: "{name}", subject: "Reset your Showbiz Studios password", intro: "Hi {name}, someone (hopefully you) asked to reset your portal password." },
  invoice: { label: "Invoice sent", vars: "{name} {number} {amount} {project}", subject: "Invoice {number} from Showbiz Studios", intro: "Hi {name}, here is invoice {number} for {amount}. You can view and download it in your client portal." },
  studioReply: { label: "Studio message / new files", vars: "{name} {project}", subject: "New update on {project}", intro: "Hi {name}, there's something new for you on {project}." },
};

export const fillTemplate = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
