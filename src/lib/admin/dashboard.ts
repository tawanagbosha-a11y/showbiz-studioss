import type { PrismaClient } from "@prisma/client";
import { balanceDue, invoiceTotals } from "@/lib/portal/billing";
import { loadFx, toUsdMinor } from "./fx";
import { ACTIVE_PROJECT } from "./projects";

const live = { deletedAt: null } as const;
const invoicePick = { id: true, number: true, type: true, status: true, amountMinor: true, taxMinor: true, currency: true, dueDate: true, payments: { where: live, select: { status: true, amountMinor: true } } } as const;

export async function loadDashboard(db: PrismaClient, now = new Date()) {
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const [newEnquiries, awaitingQuotes, activeProjects, openInvoices, overdueProjects, overdueStages, monthPayments, unread, fx] = await Promise.all([
    db.enquiry.findMany({ where: { ...live, status: "NEW" }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, name: true, company: true, services: true, createdAt: true, country: true } }),
    db.quote.findMany({ where: { ...live, status: "SENT", validUntil: { gt: now } }, orderBy: { validUntil: "asc" }, take: 8, select: { id: true, number: true, totalMinor: true, currency: true, validUntil: true, enquiry: { select: { name: true } } } }),
    db.project.findMany({ where: { ...live, status: { in: ACTIVE_PROJECT } }, orderBy: [{ dueDate: "asc" }], take: 12, select: { id: true, code: true, title: true, status: true, dueDate: true, client: { select: { clientId: true, name: true } } } }),
    db.invoice.findMany({ where: { ...live, status: { in: ["SENT", "OVERDUE"] } }, select: { ...invoicePick, client: { select: { clientId: true, name: true } } } }),
    db.project.findMany({ where: { ...live, status: { in: ACTIVE_PROJECT }, dueDate: { lt: now } }, select: { code: true, title: true, dueDate: true, client: { select: { clientId: true } } } }),
    db.projectStage.findMany({ where: { status: { not: "DONE" }, dueDate: { lt: now }, project: { ...live, status: { in: ACTIVE_PROJECT } } }, select: { name: true, dueDate: true, project: { select: { code: true, client: { select: { clientId: true } } } } } }),
    db.payment.findMany({ where: { ...live, status: "SUCCEEDED", receivedAt: { gte: monthStart } }, select: { amountMinor: true, currency: true } }),
    db.message.count({ where: { ...live, readAt: null, author: { role: "CLIENT" } } }),
    loadFx(db),
  ]);

  const overdueInvoices = openInvoices.filter((i) => i.dueDate < now && invoiceTotals(i).due > 0);
  const outstanding = balanceDue(openInvoices);
  let revenueUsd = 0;
  const revenueOther: Record<string, number> = {};
  for (const p of monthPayments) {
    const usd = toUsdMinor(p.amountMinor, p.currency, fx);
    if (usd === null) revenueOther[p.currency] = (revenueOther[p.currency] ?? 0) + p.amountMinor;
    else revenueUsd += usd;
  }
  const outstandingUsd = Object.entries(outstanding).reduce((s, [c, m]) => s + (toUsdMinor(m, c, fx) ?? 0), 0);

  return {
    newEnquiries, awaitingQuotes, activeProjects, unread,
    overdue: {
      invoices: overdueInvoices.map((i) => ({ ...i, due: invoiceTotals(i).due })),
      projects: overdueProjects,
      stages: overdueStages,
      count: overdueInvoices.length + overdueProjects.length + overdueStages.length,
    },
    revenueUsd, revenueOther, outstanding, outstandingUsd,
  };
}
