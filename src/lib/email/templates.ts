import { site, whatsappLink } from "@/config/site";
import { siteUrl } from "@/config/seo";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Branded shell. Tables + inline styles: the only layout email clients reliably render. */
function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#06122e;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#06122e;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#0a1f4d;border:1px solid #1c3a80;border-radius:4px;">
<tr><td style="padding:28px 32px 8px;"><img src="${siteUrl}/brand/logo-ice-navy.png" width="88" alt="${esc(site.name)}" style="display:block;border:0;"></td></tr>
<tr><td style="padding:8px 32px 32px;font-family:Montserrat,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.6;color:#f2f7ff;">${bodyHtml}</td></tr>
<tr><td style="padding:20px 32px;border-top:2px solid #3d7bff;font-family:Helvetica,Arial,sans-serif;font-size:12px;line-height:1.6;color:#9fb3d9;">
${esc(site.name)} (${esc(site.altName)}) · ${esc(site.address.suburb)}, ${esc(site.address.city)}, ${esc(site.address.country)}<br>
WhatsApp <a href="${whatsappLink()}" style="color:#8dbbff;">${esc(site.phone)}</a> · <a href="mailto:${esc(site.email)}" style="color:#8dbbff;">${esc(site.email)}</a>
</td></tr></table></td></tr></table></body></html>`;
}

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;"><tr><td style="background:#3d7bff;border-radius:2px;">
<a href="${href}" style="display:inline-block;padding:14px 26px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#06122e;text-decoration:none;">${esc(label)}</a></td></tr></table>`;

export function welcomeEmail(p: { name: string; clientId: string; setupUrl: string; linkDays: number }) {
  const first = p.name.split(" ")[0];
  const subject = `Welcome to Showbiz Studios: your client ID is ${p.clientId}`;
  const html = layout(subject, `
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:28px;line-height:1.2;color:#d6e6ff;">Welcome, ${esc(first)}.</h1>
<p style="margin:0 0 16px;">Thank you for choosing Showbiz Studios. You're now a client, and this is your client ID:</p>
<p style="margin:0 0 16px;padding:14px 18px;background:#06122e;border:2px dashed #3d7bff;font-family:'Courier New',monospace;font-size:22px;font-weight:bold;letter-spacing:2px;color:#8dbbff;text-align:center;">${esc(p.clientId)}</p>
<p style="margin:0 0 4px;">Quote it whenever you contact us. Next, set up your client portal, where you'll follow your project, approve designs and download your files:</p>
${button(p.setupUrl, "Set up my portal")}
<p style="margin:0 0 16px;font-size:13px;color:#9fb3d9;">This link works once and expires in ${p.linkDays} days. If it expires, request a new one at ${esc(siteUrl.replace(/^https?:\/\//, ""))}/portal/login.</p>
<p style="margin:0;">Questions? Reply to this email or WhatsApp us. We reply within one working day.</p>`);
  const text = `Welcome, ${first}.

Thank you for choosing Showbiz Studios. Your client ID is: ${p.clientId}
Quote it whenever you contact us.

Set up your client portal (works once, expires in ${p.linkDays} days):
${p.setupUrl}

Questions? Reply to this email or WhatsApp ${site.phone}. We reply within one working day.

${site.name} · ${site.address.suburb}, ${site.address.city}`;
  return { subject, html, text };
}

export function loginLinkEmail(p: { name: string; url: string; minutes: number }) {
  const subject = "Your Showbiz Studios sign-in link";
  const html = layout(subject, `
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;color:#d6e6ff;">Sign in to your portal</h1>
<p style="margin:0;">Hi ${esc(p.name.split(" ")[0])}, use the button below to sign in.</p>
${button(p.url, "Sign in")}
<p style="margin:0;font-size:13px;color:#9fb3d9;">This link works once and expires in ${p.minutes} minutes. Didn't ask for it? You can ignore this email: nobody can sign in without the link.</p>`);
  const text = `Sign in to your Showbiz Studios portal (works once, expires in ${p.minutes} minutes):\n${p.url}\n\nDidn't ask for it? Ignore this email.`;
  return { subject, html, text };
}

export function resetPasswordEmail(p: { name: string; url: string; minutes: number }) {
  const subject = "Reset your Showbiz Studios password";
  const html = layout(subject, `
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;color:#d6e6ff;">Choose a new password</h1>
<p style="margin:0;">Hi ${esc(p.name.split(" ")[0])}, someone (hopefully you) asked to reset your portal password.</p>
${button(p.url, "Choose a new password")}
<p style="margin:0;font-size:13px;color:#9fb3d9;">This link works once and expires in ${p.minutes} minutes. Didn't ask? Ignore this email: your password stays the same.</p>`);
  const text = `Choose a new Showbiz Studios password (works once, expires in ${p.minutes} minutes):\n${p.url}\n\nDidn't ask? Ignore this email.`;
  return { subject, html, text };
}

/** Internal heads-up to the studio inbox when a client does something in the portal. */
export function studioNoticeEmail(p: { title: string; clientLabel: string; lines: string[]; url: string }) {
  const subject = `[Portal] ${p.title} · ${p.clientLabel}`;
  const html = layout(subject, `
<h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#d6e6ff;">${esc(p.title)}</h1>
<p style="margin:0 0 12px;color:#8dbbff;font-weight:bold;">${esc(p.clientLabel)}</p>
${p.lines.map((l) => `<p style="margin:0 0 10px;white-space:pre-wrap;">${esc(l)}</p>`).join("")}
${button(p.url, "Open")}`);
  const text = `${p.title}\n${p.clientLabel}\n\n${p.lines.join("\n\n")}\n\n${p.url}`;
  return { subject, html, text };
}
