import type { PrismaClient } from "@prisma/client";
import { loadDashboard } from "@/lib/admin/dashboard";
import { loadFx, toUsdMinor } from "@/lib/admin/fx";
import { enquiryColumn, PIPELINE, PIPELINE_LABEL, projectColumn } from "@/lib/admin/pipeline";
import { ACTIVE_PROJECT } from "@/lib/admin/projects";
import { formatMoney } from "@/lib/money";

const DAY = 86_400_000;
const STUCK_DAYS = 7;
const short = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Harare" });

/** Monday-morning summary: pipeline, money in, money owed, stuck projects. */
export async function buildDigest(db: PrismaClient, now: Date) {
  const since = new Date(now.getTime() - 7 * DAY);
  const [enquiries, projects, payments, newLeads, accepted, fx, dash] = await Promise.all([
    db.enquiry.findMany({ where: { deletedAt: null, status: { not: "CLOSED" }, quotes: { none: { project: { isNot: null } } } }, select: { status: true, quotes: { select: { status: true } } } }),
    db.project.findMany({ where: { deletedAt: null, status: { not: "CANCELLED" } }, select: { code: true, title: true, status: true, updatedAt: true, dueDate: true, client: { select: { clientId: true } } } }),
    db.payment.findMany({ where: { deletedAt: null, status: "SUCCEEDED", receivedAt: { gte: since, lt: now } }, select: { amountMinor: true, currency: true } }),
    db.enquiry.count({ where: { deletedAt: null, createdAt: { gte: since } } }),
    db.quote.count({ where: { deletedAt: null, acceptedAt: { gte: since } } }),
    loadFx(db),
    loadDashboard(db, now),
  ]);

  const pipeline = Object.fromEntries(PIPELINE.map((c) => [c, 0])) as Record<(typeof PIPELINE)[number], number>;
  for (const e of enquiries) { const c = enquiryColumn(e.status, e.quotes.some((q) => q.status === "SENT" || q.status === "ACCEPTED")); if (c) pipeline[c]++; }
  for (const p of projects) { const c = projectColumn(p.status); if (c && (c !== "PAID" || p.updatedAt >= since)) pipeline[c]++; }

  let inUsd = 0; const inOther: Record<string, number> = {};
  for (const p of payments) { const u = toUsdMinor(p.amountMinor, p.currency, fx); if (u === null) inOther[p.currency] = (inOther[p.currency] ?? 0) + p.amountMinor; else inUsd += u; }

  const stuck = projects
    .filter((p) => ACTIVE_PROJECT.includes(p.status) && (p.updatedAt.getTime() < now.getTime() - STUCK_DAYS * DAY || (p.dueDate && p.dueDate < now)))
    .map((p) => ({ code: p.code, title: p.title, clientId: p.client.clientId, why: p.dueDate && p.dueDate < now ? `deadline passed ${short.format(p.dueDate)}` : `no change since ${short.format(p.updatedAt)}` }));

  return {
    weekLabel: `${short.format(since)} – ${short.format(new Date(now.getTime() - 1))}`,
    pipeline, newLeads, accepted, inUsd, inOther,
    owedUsd: dash.outstandingUsd, owed: dash.outstanding, overdueInvoices: dash.overdue.invoices.length,
    stuck,
  };
}

export type Digest = Awaited<ReturnType<typeof buildDigest>>;

export function digestLines(d: Digest): string[] {
  const other = Object.entries(d.inOther).map(([c, m]) => formatMoney(m, c)).join(" + ");
  const owedList = Object.entries(d.owed);
  // Show the per-currency split only when it adds something (not "$250 ($250)")
  const owed = owedList.length > 1 || (owedList.length === 1 && owedList[0][0] !== "USD") ? owedList.map(([c, m]) => formatMoney(m, c)).join(" · ") : "";
  return [
    `Pipeline: ${PIPELINE.map((c) => `${PIPELINE_LABEL[c]} ${d.pipeline[c]}`).join(" · ")}`,
    `This week: ${d.newLeads} new ${d.newLeads === 1 ? "lead" : "leads"}, ${d.accepted} ${d.accepted === 1 ? "quote" : "quotes"} accepted.`,
    `Money in: ${formatMoney(d.inUsd, "USD")}${other ? ` + ${other}` : ""}.`,
    `Money owed: ${formatMoney(d.owedUsd, "USD")}${owed ? ` (${owed})` : ""}${d.overdueInvoices ? `, ${d.overdueInvoices} overdue` : ""}.`,
    d.stuck.length ? `Needs attention:\n${d.stuck.map((s) => `• ${s.code} ${s.title} (${s.clientId}): ${s.why}`).join("\n")}` : "Nothing stuck: every active project moved this week.",
  ];
}
