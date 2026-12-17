import "server-only";
import type { Job, PrismaClient } from "@prisma/client";
import { siteUrl } from "@/config/seo";
import { BillingError, draftBalanceInvoice, markInvoiceSent, createInvoice, isOverdue } from "@/lib/admin/billing";
import { createProjectFromQuote, ProjectError } from "@/lib/admin/projects";
import { longDate, sendInvoiceEmail } from "@/lib/email/invoice-mail";
import { sendEmail } from "@/lib/email/send";
import { automatedEmail, studioNoticeEmail } from "@/lib/email/templates";
import { formatMoney } from "@/lib/money";
import { invoiceTotals } from "@/lib/portal/billing";
import { STAGE_LABEL } from "@/lib/portal/data";
import { loadBusiness } from "@/lib/settings/business";
import { loadAutomation, type AutomationKey } from "./config";
import { buildDigest, digestLines } from "./digest";
import { emit } from "./events";
import type { Handler, JobOutcome } from "./queue";
import { queueWhatsApp } from "./whatsapp";

const done = (result: string): JobOutcome => ({ status: "DONE", result });
const skip = (why: string): JobOutcome => ({ status: "SKIPPED", result: why });
const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const p = <T,>(job: Job) => job.payload as T;

/** Sends, and throws on failure so the queue retries (the outbox key stops double-sending). */
async function mail(to: string, m: { subject: string; html: string; text: string }, template: string, key: string) {
  const r = await sendEmail({ to, subject: m.subject, html: m.html, text: m.text, template, idempotencyKey: `job:${key}` });
  if (r.status === "FAILED") throw new Error(`Email failed: ${r.error}`);
  return r.status === "SKIPPED" ? "already emailed" : "emailed";
}

async function notifyStudio(key: string, title: string, clientLabel: string, lines: string[], path: string) {
  const b = await loadBusiness();
  const m = await studioNoticeEmail({ title, clientLabel, lines, url: `${siteUrl}${path}` });
  return mail(b.email, m, "studioNotice", `${key}:studio`);
}

async function gate(db: PrismaClient, k: AutomationKey) {
  return (await loadAutomation(db)).on(k);
}

// ---------- 1. New enquiry ----------

const enquiryAutoReply: Handler = async (job, db) => {
  if (!(await gate(db, "enquiryReply"))) return skip("automation off");
  const { enquiryId, quoteId } = p<{ enquiryId: string; quoteId: string | null }>(job);
  const e = await db.enquiry.findUnique({ where: { id: enquiryId } });
  if (!e || e.deletedAt) return skip("enquiry gone");
  const q = quoteId ? await db.quote.findUnique({ where: { id: quoteId } }) : null;
  const m = await automatedEmail("enquiryReceived", { name: first(e.name) }, {
    lines: q
      ? [`Your quote ${q.number} for ${formatMoney(q.totalMinor, q.currency)} is saved, valid until ${longDate.format(q.validUntil)}. Accept it online whenever you're ready.`]
      : ["Tell us anything else that helps: links, examples you like, deadlines. Just reply to this email."],
    button: q ? { url: `${siteUrl}/quote/${q.publicToken}`, label: "View my quote" } : undefined,
    whatsapp: true,
  });
  const r = await mail(e.email, m, "enquiryReceived", job.dedupeKey);
  if (e.phone) {
    await queueWhatsApp(db, {
      dedupeKey: `wa:${job.dedupeKey}`, to: e.phone, context: "enquiry", label: `${e.name}${q ? ` · ${q.number}` : " · new enquiry"}`, clientId: e.clientId,
      body: `Hi ${first(e.name)}, it's Showbiz Studios. Thanks for your ${q ? `quote request (${q.number})` : "enquiry"}! Any questions, just reply here.`,
    });
  }
  return done(r);
};

const enquiryNotifyStudio: Handler = async (job, db) => {
  if (!(await gate(db, "enquiryReply"))) return skip("automation off");
  const { enquiryId, quoteId } = p<{ enquiryId: string; quoteId: string | null }>(job);
  const e = await db.enquiry.findUnique({ where: { id: enquiryId }, include: { client: { select: { clientId: true } } } });
  if (!e) return skip("enquiry gone");
  const q = quoteId ? await db.quote.findUnique({ where: { id: quoteId } }) : null;
  const lines = [
    `${e.email}${e.phone ? ` · ${e.phone}` : ""} · ${e.city ? `${e.city}, ` : ""}${e.country}`,
    `Services: ${e.services.join(", ") || "not specified"} · timeline: ${e.timeline ?? "—"} · found us: ${e.source ?? "—"}`,
    q ? `Quote ${q.number}: ${formatMoney(q.totalMinor, q.currency)} (auto-priced)` : "No quote yet: price it by hand.",
    e.message ? `“${e.message}”` : "",
  ].filter(Boolean);
  return done(await notifyStudio(job.dedupeKey, q ? "New quote request" : "New enquiry", e.client ? `${e.client.clientId} ${e.name}` : `${e.name}${e.company ? ` (${e.company})` : ""}`, lines, "/admin/leads"));
};

// ---------- 2. Quote reminders + expiry ----------

const quoteReminder: Handler = async (job, db) => {
  const now = new Date();
  if (!(await gate(db, "quoteReminders"))) return skip("automation off");
  const { quoteId, step } = p<{ quoteId: string; step: number }>(job);
  const q = await db.quote.findUnique({ where: { id: quoteId }, include: { enquiry: true } });
  if (!q || q.deletedAt || !q.enquiry) return skip("quote gone");
  if (q.status !== "SENT") return skip(`quote is ${q.status.toLowerCase()}`);
  if (q.validUntil <= now) return skip("quote already expired");
  const vars = { name: first(q.enquiry.name), number: q.number, amount: formatMoney(q.totalMinor, q.currency), date: longDate.format(q.validUntil) };
  const m = await automatedEmail("quoteReminder", vars, { button: { url: `${siteUrl}/quote/${q.publicToken}`, label: "View and accept" }, whatsapp: true, small: "Questions or changes? Just reply." });
  const r = await mail(q.enquiry.email, m, "quoteReminder", job.dedupeKey);
  if (q.enquiry.phone) {
    await queueWhatsApp(db, {
      dedupeKey: `wa:${job.dedupeKey}`, to: q.enquiry.phone, context: "quote.reminder", label: `${q.enquiry.name} · ${q.number} (reminder ${step})`, clientId: q.clientId,
      body: `Hi ${vars.name}, just checking in on your Showbiz Studios quote ${q.number} (${vars.amount}). It's valid until ${vars.date}: ${siteUrl}/quote/${q.publicToken}`,
    });
  }
  return done(`${r} (reminder ${step})`);
};

const quoteExpire: Handler = async (job, db) => {
  const { quoteId } = p<{ quoteId: string }>(job);
  const { count } = await db.quote.updateMany({ where: { id: quoteId, status: "SENT", validUntil: { lte: new Date() } }, data: { status: "EXPIRED" } });
  if (!count) return skip("not open any more");
  await db.activityLog.create({ data: { action: "quote.expired", entityType: "quote", entityId: quoteId } });
  if (!(await gate(db, "quoteReminders"))) return done("expired (no email: automation off)");
  const q = await db.quote.findUniqueOrThrow({ where: { id: quoteId }, include: { enquiry: true } });
  if (!q.enquiry) return done("expired");
  const m = await automatedEmail("quoteExpired", { name: first(q.enquiry.name), number: q.number }, { button: { url: `${siteUrl}/quote`, label: "Get a fresh quote" }, whatsapp: true });
  return done(`expired, ${await mail(q.enquiry.email, m, "quoteExpired", job.dedupeKey)}`);
};

// ---------- 3. Quote accepted ----------

const quoteAccepted: Handler = async (job, db) => {
  if (!(await gate(db, "quoteAccepted"))) return skip("automation off (create the project by hand)");
  const { quoteId } = p<{ quoteId: string }>(job);
  const q = await db.quote.findUnique({ where: { id: quoteId }, include: { project: true, client: true } });
  if (!q || q.status !== "ACCEPTED" || !q.client) return skip("quote not accepted");
  let projectId = q.project?.id;
  if (!projectId) {
    try {
      projectId = (await createProjectFromQuote(db, quoteId)).project.id;
    } catch (e) {
      if (!(e instanceof ProjectError)) throw e;
      projectId = (await db.project.findUnique({ where: { quoteId } }))?.id;
      if (!projectId) return skip(e.message);
    }
  }
  const project = await db.project.findUniqueOrThrow({ where: { id: projectId } });
  const deposit = await db.invoice.findFirst({ where: { projectId, type: "DEPOSIT", deletedAt: null, status: { not: "VOID" } } });
  let note = `project ${project.code}`;
  // DRAFT = not sent yet. SENT on a retry = we marked it but the email failed last time (the key stops a double send).
  if (deposit && (deposit.status === "DRAFT" || (deposit.status === "SENT" && job.attempts > 1))) {
    const sent = await markInvoiceSent(db, deposit.id);
    const r = await sendInvoiceEmail(db, deposit.id, `job:${job.dedupeKey}:deposit`);
    if (r.status === "FAILED") throw new Error(`Deposit invoice email failed: ${r.error}`);
    await emit(db, { type: "invoice.sent", invoiceId: deposit.id, dueDate: sent.dueDate });
    note += `, deposit ${deposit.number} sent`;
    if (q.client.phone || q.client.whatsapp) {
      await queueWhatsApp(db, {
        dedupeKey: `wa:${job.dedupeKey}`, to: (q.client.whatsapp ?? q.client.phone)!, context: "deposit", label: `${q.client.clientId} ${q.client.name} · ${deposit.number}`, clientId: q.client.id,
        body: `Hi ${first(q.client.name)}, thanks for accepting quote ${q.number}! Your deposit invoice ${deposit.number} (${formatMoney(deposit.amountMinor + deposit.taxMinor, deposit.currency)}) is in your client portal: ${siteUrl}/portal/billing`,
      });
    }
  }
  await notifyStudio(job.dedupeKey, "Quote accepted", `${q.client.clientId} ${q.client.name}`, [`${q.number}: ${formatMoney(q.totalMinor, q.currency)}`, note], `/admin/projects/${project.code}`);
  return done(note);
};

// ---------- 4. Deposit paid ----------

const depositPaid: Handler = async (job, db) => {
  if (!(await gate(db, "depositPaid"))) return skip("automation off");
  const { projectId } = p<{ projectId: string }>(job);
  const pr = await db.project.findUnique({ where: { id: projectId }, include: { client: true } });
  if (!pr || pr.deletedAt) return skip("project gone");
  const name = `${pr.title} (${pr.code})`;
  const lines = pr.briefSubmittedAt ? ["We already have your brief, so we're getting started."] : ["The brief takes about 10 minutes: your goals, colours, references and deadlines."];
  const m = await automatedEmail("briefRequest", { name: first(pr.client.name), project: name }, { button: { url: `${siteUrl}/portal/projects/${pr.code}#brief`, label: pr.briefSubmittedAt ? "Open my project" : "Fill in the brief" }, lines });
  const r = await mail(pr.client.email, m, "briefRequest", job.dedupeKey);
  await notifyStudio(job.dedupeKey, "Deposit paid", `${pr.client.clientId} ${pr.client.name}`, [`${name} can start.`, pr.briefSubmittedAt ? "Brief already in." : "Brief requested from the client."], `/admin/projects/${pr.code}`);
  return done(r);
};

// ---------- 5. Stage changes ----------

const STAGE_NEWS: Record<string, string> = {
  CONCEPT: "we've started on your first concepts",
  DESIGN: "your design is under way",
  REVISIONS: "we're working on your changes",
  FINAL: "we're preparing your final files",
  DELIVERED: "your designs are ready to hand over",
};

const stageChanged: Handler = async (job, db) => {
  if (!(await gate(db, "stageUpdates"))) return skip("automation off");
  const { projectId, stage, status } = p<{ projectId: string; stage: string; status: string }>(job);
  if (status !== "ACTIVE" || !STAGE_NEWS[stage]) return skip("no client update for this change");
  const pr = await db.project.findUnique({ where: { id: projectId }, include: { client: true, stages: true } });
  if (!pr || pr.deletedAt || pr.status === "CANCELLED") return skip("project closed");
  if (pr.stages.find((s) => s.name === stage)?.status !== "ACTIVE") return skip("stage changed again before the email went");
  const m = await automatedEmail("stageChanged", { name: first(pr.client.name), project: pr.title, stage: `${STAGE_LABEL[stage as keyof typeof STAGE_LABEL]}: ${STAGE_NEWS[stage]}` }, {
    button: { url: `${siteUrl}/portal/projects/${pr.code}`, label: "See progress" },
  });
  return done(await mail(pr.client.email, m, "stageChanged", job.dedupeKey));
};

// ---------- 6. Revision limit ----------

/** The extra-revision price from the rates config, in the project's currency. */
async function extraRevisionPrice(db: PrismaClient, projectId: string) {
  const [rate, pr] = await Promise.all([
    db.rate.findFirst({ where: { kind: "EXTRA_REVISION", active: true, deletedAt: null }, orderBy: { sortOrder: "asc" } }),
    db.project.findUniqueOrThrow({ where: { id: projectId }, include: { quote: true } }),
  ]);
  if (!rate || rate.percentBps || rate.priceUsdMinor <= 0) return null; // not priced yet: offer nothing, bill by hand
  const currency = pr.quote?.currency ?? "USD";
  const fx = pr.quote ? Number(pr.quote.fxRate) : 1;
  return { minor: Math.round(rate.priceUsdMinor * fx), currency, placeholder: rate.isPlaceholder, name: rate.name };
}

const revisionLimitReached: Handler = async (job, db) => {
  if (!(await gate(db, "revisionOffer"))) return skip("automation off");
  const { projectId } = p<{ projectId: string }>(job);
  const pr = await db.project.findUnique({ where: { id: projectId }, include: { client: true } });
  if (!pr) return skip("project gone");
  const price = await extraRevisionPrice(db, projectId);
  if (!price) return skip("no extra-revision price set in Rates");
  const m = await automatedEmail("revisionOffer", { name: first(pr.client.name), project: pr.title, limit: String(pr.revisionLimit), price: formatMoney(price.minor, price.currency) }, {
    button: { url: `${siteUrl}/portal/projects/${pr.code}`, label: "Open my project" }, small: "Nothing to pay unless you ask for another round.",
  });
  return done(await mail(pr.client.email, m, "revisionOffer", job.dedupeKey));
};

const revisionPaidExtra: Handler = async (job, db) => {
  if (!(await gate(db, "revisionOffer"))) return skip("automation off (invoice it by hand)");
  const { revisionId } = p<{ revisionId: string }>(job);
  const rev = await db.revision.findUnique({ where: { id: revisionId }, include: { project: { include: { client: true } } } });
  if (!rev || rev.deletedAt || !rev.isPaidExtra) return skip("not a paid extra round");
  // Idempotent across retries: the invoice id is remembered in the activity log
  const prior = await db.activityLog.findFirst({ where: { action: "automation.extra_revision_invoiced", entityId: revisionId } });
  let invoiceId = (prior?.meta as { invoiceId?: string } | null)?.invoiceId;
  if (!invoiceId) {
    const price = await extraRevisionPrice(db, rev.projectId);
    if (!price) return skip("no extra-revision price set in Rates");
    const inv = await createInvoice(db, { clientId: rev.project.clientId, projectId: rev.projectId, type: "EXTRA", currency: price.currency, amountMinor: price.minor, dueDate: new Date(Date.now() + 7 * 86_400_000) });
    invoiceId = inv.id;
    await db.activityLog.create({ data: { action: "automation.extra_revision_invoiced", entityType: "revision", entityId: revisionId, meta: { invoiceId, number: inv.number, revision: rev.number } } });
  }
  const inv = await markInvoiceSent(db, invoiceId);
  const r = await sendInvoiceEmail(db, invoiceId, `job:${job.dedupeKey}`);
  if (r.status === "FAILED") throw new Error(`Invoice email failed: ${r.error}`);
  await emit(db, { type: "invoice.sent", invoiceId, dueDate: inv.dueDate });
  return done(`invoiced ${inv.number}`);
};

// ---------- 7. Delivered → final invoice → review ----------

const projectDelivered: Handler = async (job, db) => {
  if (!(await gate(db, "delivered"))) return skip("automation off");
  const { projectId } = p<{ projectId: string }>(job);
  const pr = await db.project.findUnique({ where: { id: projectId }, include: { client: true } });
  if (!pr || pr.deletedAt || pr.status === "CANCELLED") return skip("project closed");
  if (!pr.quoteId) return skip("no quote to bill from: invoice it by hand");
  try { await draftBalanceInvoice(db, projectId); } catch (e) { if (!(e instanceof BillingError)) throw e; }
  const bal = await db.invoice.findFirst({ where: { projectId, type: "BALANCE", deletedAt: null, status: { not: "VOID" } }, orderBy: { createdAt: "desc" } });
  if (!bal) return skip("nothing left to bill");
  if (bal.status !== "DRAFT" && !(bal.status === "SENT" && job.attempts > 1)) return skip(`final invoice ${bal.number} already ${bal.status.toLowerCase()}`);
  const sent = await markInvoiceSent(db, bal.id);
  const r = await sendInvoiceEmail(db, bal.id, `job:${job.dedupeKey}`);
  if (r.status === "FAILED") throw new Error(`Final invoice email failed: ${r.error}`);
  await emit(db, { type: "invoice.sent", invoiceId: bal.id, dueDate: sent.dueDate });
  return done(`final invoice ${bal.number} sent; files unlock when it's paid`);
};

const reviewRequest: Handler = async (job, db) => {
  if (!(await gate(db, "delivered"))) return skip("automation off");
  const { projectId } = p<{ projectId: string }>(job);
  const pr = await db.project.findUnique({ where: { id: projectId }, include: { client: true, review: true } });
  if (!pr || pr.deletedAt || pr.status === "CANCELLED") return skip("project closed");
  if (pr.review) return skip("already reviewed");
  const m = await automatedEmail("reviewRequest", { name: first(pr.client.name), project: pr.title }, { button: { url: `${siteUrl}/portal/projects/${pr.code}#review`, label: "Leave a review" }, small: "We only publish it if you say we can." });
  return done(await mail(pr.client.email, m, "reviewRequest", job.dedupeKey));
};

// ---------- 8. Overdue invoices ----------

const invoiceReminder: Handler = async (job, db) => {
  if (!(await gate(db, "invoiceReminders"))) return skip("automation off");
  const { invoiceId, step } = p<{ invoiceId: string; step: 1 | 2 | 3 }>(job);
  const inv = await db.invoice.findUnique({ where: { id: invoiceId }, include: { client: true, payments: { where: { deletedAt: null } } } });
  if (!inv || inv.deletedAt) return skip("invoice gone");
  const { due } = invoiceTotals(inv);
  if (inv.status === "VOID" || inv.status === "PAID" || due <= 0) return skip("paid or voided");
  if (!isOverdue(inv)) return skip("not overdue");
  const vars = { name: first(inv.client.name), number: inv.number, amount: formatMoney(due, inv.currency), date: longDate.format(inv.dueDate) };
  const m = await automatedEmail(`invoiceReminder${step}` as "invoiceReminder1", vars, { button: { url: `${siteUrl}/portal/pay/${inv.number}`, label: "View and pay" }, whatsapp: true });
  const r = await mail(inv.client.email, m, "invoiceReminder", job.dedupeKey);
  const to = inv.client.whatsapp ?? inv.client.phone;
  if (to) {
    await queueWhatsApp(db, {
      dedupeKey: `wa:${job.dedupeKey}`, to, context: "invoice.reminder", label: `${inv.client.clientId} ${inv.client.name} · ${inv.number} (reminder ${step})`, clientId: inv.clientId,
      body: `Hi ${vars.name}, a ${step === 1 ? "friendly " : ""}reminder from Showbiz Studios: invoice ${inv.number} for ${vars.amount} was due ${vars.date}. Pay here (EcoCash, OneMoney or card): ${siteUrl}/portal/pay/${inv.number}`,
    });
  }
  return done(`${r} (reminder ${step})`);
};

// ---------- Payments (Stage 9) ----------

const METHOD_LABEL: Record<string, string> = { CARD: "card", MOBILE_MONEY: "mobile money", BANK_TRANSFER: "bank transfer", CASH: "cash", OTHER: "other" };

const paymentReceipt: Handler = async (job, db) => {
  const { paymentId } = p<{ paymentId: string }>(job);
  const pay = await db.payment.findUnique({ where: { id: paymentId }, include: { invoice: { include: { client: true, project: true } } } });
  if (!pay || pay.status !== "SUCCEEDED" || !pay.receiptNumber) return skip("not a confirmed payment");
  const inv = pay.invoice;
  const amount = formatMoney(pay.amountMinor, pay.currency);
  const lines = [
    `Paid by ${METHOD_LABEL[pay.method]}${pay.feeMinor ? ` (plus ${formatMoney(pay.feeMinor, pay.currency)} payment fee)` : ""} on ${longDate.format(pay.receivedAt ?? pay.createdAt)}.`,
    inv.project?.status === "PAID" ? `Everything on ${inv.project.title} is paid: your final files are unlocked in the portal.` : "",
  ].filter(Boolean);
  const m = await automatedEmail("paymentReceipt", { name: first(inv.client.name), number: inv.number, amount, receipt: pay.receiptNumber }, {
    lines, button: { url: `${siteUrl}/portal/receipts/${pay.receiptNumber}/pdf`, label: "Download receipt (PDF)" },
  });
  const r = await mail(inv.client.email, m, "paymentReceipt", job.dedupeKey);
  // The studio already knows about payments it recorded itself
  if (pay.provider !== "manual") {
    await notifyStudio(job.dedupeKey, `Payment received: ${amount}`, `${inv.client.clientId} ${inv.client.name}`,
      [`${inv.number} · ${pay.provider === "proof" ? "proof approved" : `online (${pay.provider})`} · receipt ${pay.receiptNumber}`], "/admin/invoices");
  }
  return done(r);
};

const proofNotify: Handler = async (job, db) => {
  const { paymentId } = p<{ paymentId: string }>(job);
  const pay = await db.payment.findUnique({ where: { id: paymentId }, include: { invoice: { include: { client: true } } } });
  if (!pay || pay.status !== "PENDING") return skip("already checked");
  const c = pay.invoice.client;
  return done(await notifyStudio(job.dedupeKey, "Proof of payment to check", `${c.clientId} ${c.name}`,
    [`${formatMoney(pay.amountMinor, pay.currency)} by ${METHOD_LABEL[pay.method]} for ${pay.invoice.number}${pay.reference ? ` · ref ${pay.reference}` : ""}`, "Approve or reject it on the Invoices page."], "/admin/invoices"));
};

const proofRejected: Handler = async (job, db) => {
  const { paymentId } = p<{ paymentId: string }>(job);
  const pay = await db.payment.findUnique({ where: { id: paymentId }, include: { invoice: { include: { client: true } } } });
  if (!pay || pay.status !== "FAILED") return skip("not rejected");
  const c = pay.invoice.client;
  const m = await automatedEmail("proofRejected", { name: first(c.name), number: pay.invoice.number, amount: formatMoney(pay.amountMinor, pay.currency), reason: pay.note ?? "" }, {
    button: { url: `${siteUrl}/portal/billing`, label: "Open my invoices" }, whatsapp: true,
  });
  return done(await mail(c.email, m, "proofRejected", job.dedupeKey));
};

// ---------- 9. Weekly digest ----------

const weeklyDigest: Handler = async (job, db) => {
  if (!(await gate(db, "weeklyDigest"))) return skip("automation off");
  const d = await buildDigest(db, new Date());
  const b = await loadBusiness();
  const m = await automatedEmail("weeklyDigest", { week: d.weekLabel }, { lines: digestLines(d), button: { url: `${siteUrl}/admin`, label: "Open the dashboard" } });
  return done(await mail(b.email, m, "weeklyDigest", job.dedupeKey));
};

// ---------- Monitoring ----------

const errorAlert: Handler = async (job) => {
  const e = p<{ kind: string; message: string; where: string; digest?: string; stack?: string; firstSeen: string; sig: string }>(job);
  const b = await loadBusiness();
  const lines = [
    `Where: ${e.where}`,
    `What: ${e.message.slice(0, 400)}`,
    `When: ${new Date(e.firstSeen).toUTCString()}${e.digest ? ` · digest ${e.digest}` : ""}`,
    "Repeats of this same problem in the next hour won't send another email.",
    e.kind === "job" ? "Open Automation to retry or cancel the job." : "Check the server logs for the full details (search for the code below).",
    `Code: ${e.sig}`,
  ];
  const m = await studioNoticeEmail({ title: e.kind === "job" ? "An automation job failed" : "Something went wrong on the site", clientLabel: "Site health", lines, url: `${siteUrl}${e.kind === "job" ? "/admin/automation" : "/admin"}` });
  return done(await mail(process.env.ALERT_EMAIL || b.email, m, "errorAlert", job.dedupeKey));
};

export const HANDLERS: Record<string, Handler> = {
  "monitor.error_alert": errorAlert,
  "enquiry.auto_reply": enquiryAutoReply,
  "enquiry.notify_studio": enquiryNotifyStudio,
  "quote.reminder": quoteReminder,
  "quote.expire": quoteExpire,
  "quote.accepted": quoteAccepted,
  "deposit.paid": depositPaid,
  "project.stage_changed": stageChanged,
  "revision.limit_reached": revisionLimitReached,
  "revision.paid_extra": revisionPaidExtra,
  "project.delivered": projectDelivered,
  "review.request": reviewRequest,
  "invoice.reminder": invoiceReminder,
  "digest.weekly": weeklyDigest,
  "payment.receipt": paymentReceipt,
  "payment.proof_notify": proofNotify,
  "payment.proof_rejected": proofRejected,
};

export const JOB_LABEL: Record<string, string> = {
  "monitor.error_alert": "Error alert to studio",
  "enquiry.auto_reply": "Auto-reply to enquiry",
  "enquiry.notify_studio": "Tell studio: new enquiry",
  "quote.reminder": "Quote reminder",
  "quote.expire": "Expire quote",
  "quote.accepted": "Quote accepted: project + deposit",
  "deposit.paid": "Deposit paid: brief request",
  "project.stage_changed": "Stage update to client",
  "revision.limit_reached": "Revision limit: offer extra round",
  "revision.paid_extra": "Invoice extra revision",
  "project.delivered": "Final invoice",
  "review.request": "Review request",
  "invoice.reminder": "Invoice reminder",
  "digest.weekly": "Weekly digest",
  "payment.receipt": "Payment receipt",
  "payment.proof_notify": "Tell studio: proof to check",
  "payment.proof_rejected": "Proof not accepted: tell client",
};
