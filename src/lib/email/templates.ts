import "server-only";
import { paynowConfigFromEnv } from "@/lib/payments/paynow";
import { site } from "@/config/site";
import { siteUrl } from "@/config/seo";
import { waLink, fillTemplate, type Business, type EmailTemplateKey } from "@/config/business";
import { loadBusiness, loadEmailText } from "@/lib/settings/business";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const firstName = (n: string) => n.trim().split(/\s+/)[0] || n;

/** Branded shell. Tables + inline styles: the only layout email clients reliably render. */
function layout(b: Business, title: string, bodyHtml: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#06122e;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#06122e;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0a1f4d;border:1px solid #1c3a80;border-radius:4px;">
<tr><td style="padding:28px 32px 8px;"><img src="${siteUrl}/brand/logo-ice-navy.png" width="88" alt="${esc(site.name)}" style="display:block;border:0;"></td></tr>
<tr><td style="padding:8px 32px 32px;font-family:Montserrat,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#f2f7ff;">${bodyHtml}</td></tr>
<tr><td style="padding:20px 32px;border-top:2px solid #3d7bff;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#9fb3d9;">
${esc(site.name)} (${esc(site.altName)}) · ${esc(b.suburb)}, ${esc(b.city)}, ${esc(b.country)}<br>
WhatsApp <a href="${esc(waLink(b))}" style="color:#8dbbff;">${esc(b.phone)}</a> · <a href="mailto:${esc(b.email)}" style="color:#8dbbff;">${esc(b.email)}</a>
</td></tr></table></td></tr></table></body></html>`;
}

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;"><tr><td style="background:#3d7bff;border-radius:2px;">
<a href="${esc(href)}" style="display:inline-block;padding:14px 26px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#06122e;text-decoration:none;">${esc(label)}</a></td></tr></table>`;

const h1 = (s: string) => `<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;line-height:1.2;color:#d6e6ff;">${esc(s)}</h1>`;
const para = (s: string, extra = "") => `<p style="margin:0 0 16px;white-space:pre-wrap;${extra}">${esc(s)}</p>`;
const small = (s: string) => `<p style="margin:0;font-size:13px;color:#9fb3d9;">${esc(s)}</p>`;

/** Subject + intro come from Admin > Settings > Email wording (with safe defaults). */
async function wording(key: EmailTemplateKey, vars: Record<string, string>) {
  const [b, t] = await Promise.all([loadBusiness(), loadEmailText(key)]);
  return { b, subject: fillTemplate(t.subject, vars), intro: fillTemplate(t.intro, vars) };
}

export async function welcomeEmail(p: { name: string; clientId: string; setupUrl: string; linkDays: number }) {
  const first = firstName(p.name);
  const { b, subject, intro } = await wording("welcome", { name: first, clientId: p.clientId });
  const html = layout(b, subject, `
${h1(`Welcome, ${first}.`)}
${para(intro)}
<p style="margin:0 0 16px;padding:14px 18px;background:#06122e;border:2px dashed #3d7bff;font-family:'Courier New',monospace;font-size:22px;font-weight:bold;letter-spacing:2px;color:#8dbbff;text-align:center;">${esc(p.clientId)}</p>
${para("Next, set up your client portal, where you'll follow your project, approve designs and download your files:", "margin-bottom:4px;")}
${button(p.setupUrl, "Set up my portal")}
${small(`This link works once and expires in ${p.linkDays} days. If it expires, request a new one at ${siteUrl.replace(/^https?:\/\//, "")}/portal/login.`)}
<p style="margin:16px 0 0;">Questions? Reply to this email or WhatsApp us. We reply within one working day.</p>`);
  const text = `Welcome, ${first}.

${intro}
Your client ID: ${p.clientId}

Set up your client portal (works once, expires in ${p.linkDays} days):
${p.setupUrl}

Questions? Reply to this email or WhatsApp ${b.phone}. We reply within one working day.

${site.name} · ${b.suburb}, ${b.city}`;
  return { subject, html, text };
}

export async function loginLinkEmail(p: { name: string; url: string; minutes: number }) {
  const { b, subject, intro } = await wording("loginLink", { name: firstName(p.name) });
  const html = layout(b, subject, `
${h1("Sign in to your portal")}
${para(intro, "margin:0;")}
${button(p.url, "Sign in")}
${small(`This link works once and expires in ${p.minutes} minutes. Didn't ask for it? You can ignore this email: nobody can sign in without the link.`)}`);
  const text = `${intro}\n\nSign in (works once, expires in ${p.minutes} minutes):\n${p.url}\n\nDidn't ask for it? Ignore this email.`;
  return { subject, html, text };
}

export async function resetPasswordEmail(p: { name: string; url: string; minutes: number }) {
  const { b, subject, intro } = await wording("resetPassword", { name: firstName(p.name) });
  const html = layout(b, subject, `
${h1("Choose a new password")}
${para(intro, "margin:0;")}
${button(p.url, "Choose a new password")}
${small(`This link works once and expires in ${p.minutes} minutes. Didn't ask? Ignore this email: your password stays the same.`)}`);
  const text = `${intro}\n\nChoose a new password (works once, expires in ${p.minutes} minutes):\n${p.url}\n\nDidn't ask? Ignore this email.`;
  return { subject, html, text };
}

export async function invoiceEmail(p: { name: string; number: string; amount: string; project: string; dueDate: string | null; url: string; payment: string }) {
  const { b, subject, intro } = await wording("invoice", { name: firstName(p.name), number: p.number, amount: p.amount, project: p.project });
  const how = p.payment || b.paymentInstructions;
  const payLine = paynowConfigFromEnv()
    ? `Pay online with EcoCash, OneMoney or card, or by bank transfer quoting ${p.number} as the reference.`
    : `Please quote ${p.number} as the payment reference.`;
  const html = layout(b, subject, `
${h1(`Invoice ${p.number}`)}
${para(intro)}
<p style="margin:0 0 16px;font-size:22px;font-weight:bold;color:#8dbbff;">${esc(p.amount)}${p.dueDate ? `<span style="display:block;font-size:13px;font-weight:normal;color:#9fb3d9;">Due ${esc(p.dueDate)}</span>` : ""}</p>
${how ? para(`How to pay: ${how}`) : ""}
${para(payLine)}
${button(p.url, "View and pay")}`);
  const text = `${intro}\n\nAmount: ${p.amount}${p.dueDate ? `\nDue: ${p.dueDate}` : ""}\n${how ? `\nHow to pay: ${how}\n` : ""}\n${payLine}\n\n${p.url}`;
  return { subject, html, text };
}

/** Client-facing heads-up: the studio posted a message or uploaded files. */
export async function studioReplyEmail(p: { name: string; project: string; lines: string[]; url: string }) {
  const { b, subject, intro } = await wording("studioReply", { name: firstName(p.name), project: p.project });
  const html = layout(b, subject, `
${h1(p.project)}
${para(intro)}
${p.lines.map((l) => para(l, "padding-left:12px;border-left:3px solid #3d7bff;")).join("")}
${button(p.url, "Open my portal")}`);
  const text = `${intro}\n\n${p.lines.join("\n\n")}\n\n${p.url}`;
  return { subject, html, text };
}

/** Internal heads-up to the studio inbox when a client does something in the portal. */
export async function studioNoticeEmail(p: { title: string; clientLabel: string; lines: string[]; url: string }) {
  const b = await loadBusiness();
  const subject = `[Portal] ${p.title} · ${p.clientLabel}`;
  const html = layout(b, subject, `
${h1(p.title)}
<p style="margin:0 0 12px;color:#8dbbff;font-weight:bold;">${esc(p.clientLabel)}</p>
${p.lines.map((l) => para(l, "margin-bottom:10px;")).join("")}
${button(p.url, "Open")}`);
  const text = `${p.title}\n${p.clientLabel}\n\n${p.lines.join("\n\n")}\n\n${p.url}`;
  return { subject, html, text };
}

/**
 * Any automated email: editable subject + opening (Settings > Email wording), then optional
 * detail lines, a button and small print. Used by the Stage 8 automations.
 */
export async function automatedEmail(
  key: EmailTemplateKey,
  vars: Record<string, string>,
  body: { heading?: string; lines?: string[]; button?: { url: string; label: string }; small?: string; whatsapp?: boolean } = {},
) {
  const { b, subject, intro } = await wording(key, vars);
  const wa = body.whatsapp ? `Prefer WhatsApp? Message us: ${waLink(b)}` : "";
  const html = layout(b, subject, `
${body.heading ? h1(body.heading) : ""}
${para(intro)}
${(body.lines ?? []).map((l) => para(l)).join("")}
${body.button ? button(body.button.url, body.button.label) : ""}
${body.whatsapp ? `<p style="margin:0 0 16px;">Prefer WhatsApp? <a href="${esc(waLink(b))}" style="color:#8dbbff;">Message us on ${esc(b.phone)}</a>.</p>` : ""}
${body.small ? small(body.small) : ""}`);
  const text = [intro, ...(body.lines ?? []), body.button ? `${body.button.label}: ${body.button.url}` : "", wa, body.small ?? ""].filter(Boolean).join("\n\n");
  return { subject, html, text, intro };
}
