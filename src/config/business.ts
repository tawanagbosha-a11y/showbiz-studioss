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

export type EmailTemplateKey =
  | "welcome" | "loginLink" | "resetPassword" | "invoice" | "studioReply"
  | "enquiryReceived" | "quoteReminder" | "quoteExpired" | "briefRequest" | "stageChanged" | "revisionOffer"
  | "reviewRequest" | "invoiceReminder1" | "invoiceReminder2" | "invoiceReminder3" | "weeklyDigest"
  | "paymentReceipt" | "proofRejected";
export type EmailTemplateText = { subject: string; intro: string };

/** {name}, {clientId}, {number}, {amount}, {project} are filled in when the email is sent. */
export const DEFAULT_EMAIL_TEXT: Record<EmailTemplateKey, EmailTemplateText & { label: string; vars: string }> = {
  welcome: { label: "Welcome (new client)", vars: "{name} {clientId}", subject: "Welcome to Showbiz Studios: your client ID is {clientId}", intro: "Hi {name}, thanks for choosing Showbiz Studios. Your client ID is below: quote it whenever you contact us." },
  loginLink: { label: "Sign-in link", vars: "{name}", subject: "Your Showbiz Studios sign-in link", intro: "Hi {name}, use the button below to sign in." },
  resetPassword: { label: "Password reset", vars: "{name}", subject: "Reset your Showbiz Studios password", intro: "Hi {name}, someone (hopefully you) asked to reset your portal password." },
  invoice: { label: "Invoice sent", vars: "{name} {number} {amount} {project}", subject: "Invoice {number} from Showbiz Studios", intro: "Hi {name}, here is invoice {number} for {amount}. You can view and download it in your client portal." },
  studioReply: { label: "Studio message / new files", vars: "{name} {project}", subject: "New update on {project}", intro: "Hi {name}, there's something new for you on {project}." },
  enquiryReceived: { label: "Auto-reply to a new enquiry", vars: "{name}", subject: "Thanks {name}, we've got your message", intro: "Hi {name}, thanks for getting in touch with Showbiz Studios. A real person reads every enquiry and we reply within one working day." },
  quoteReminder: { label: "Quote reminder", vars: "{name} {number} {amount} {date}", subject: "Your quote {number} is still open", intro: "Hi {name}, a quick reminder: your quote {number} for {amount} is ready whenever you are. It's valid until {date}." },
  quoteExpired: { label: "Quote expired", vars: "{name} {number}", subject: "Your quote {number} has expired", intro: "Hi {name}, your quote {number} has now expired. Still keen? Reply or WhatsApp us and we'll send a fresh one." },
  briefRequest: { label: "Deposit received: send the brief", vars: "{name} {project}", subject: "Deposit received: let's start {project}", intro: "Hi {name}, we've received your deposit, thank you! Next step: the short brief, so we can start on {project}." },
  stageChanged: { label: "Project moved to a new stage", vars: "{name} {project} {stage}", subject: "{project}: {stage}", intro: "Hi {name}, an update on {project}: {stage}." },
  revisionOffer: { label: "Revision limit reached", vars: "{name} {project} {limit} {price}", subject: "About further changes to {project}", intro: "Hi {name}, you've now used the {limit} revision rounds included in {project}. If you'd like another round after this, it's {price} per extra round, and we'll invoice it when you ask." },
  reviewRequest: { label: "Review request", vars: "{name} {project}", subject: "How did we do on {project}?", intro: "Hi {name}, it's been a week since we delivered {project}. Would you tell us how it went? It takes a minute and helps us a lot." },
  invoiceReminder1: { label: "Invoice reminder 1 (friendly)", vars: "{name} {number} {amount} {date}", subject: "Friendly reminder: invoice {number}", intro: "Hi {name}, just a friendly reminder that invoice {number} for {amount} was due on {date}. If you've already paid, thank you, and please ignore this." },
  invoiceReminder2: { label: "Invoice reminder 2", vars: "{name} {number} {amount} {date}", subject: "Invoice {number} is overdue", intro: "Hi {name}, invoice {number} for {amount} is now overdue (due {date}). Could you let us know when we can expect payment?" },
  invoiceReminder3: { label: "Invoice reminder 3 (final)", vars: "{name} {number} {amount} {date}", subject: "Final reminder: invoice {number}", intro: "Hi {name}, this is our final reminder about invoice {number} for {amount}, due {date}. Please pay or get in touch this week so we can keep your project moving." },
  paymentReceipt: { label: "Payment receipt", vars: "{name} {number} {amount} {receipt}", subject: "Payment received: {amount} for {number}", intro: "Hi {name}, thank you! We've received {amount} for invoice {number}. Your receipt {receipt} is attached in your client portal." },
  proofRejected: { label: "Proof of payment not accepted", vars: "{name} {number} {amount} {reason}", subject: "About your payment for {number}", intro: "Hi {name}, we couldn't match the proof of payment you sent for {amount} on invoice {number}: {reason}. Please check and send it again, or WhatsApp us." },
  weeklyDigest: { label: "Weekly digest (to you)", vars: "{week}", subject: "Showbiz Studios: your week ({week})", intro: "Here's your weekly round-up." },
};

export const fillTemplate = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
