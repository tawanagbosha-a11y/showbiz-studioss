import type { PrismaClient } from "@prisma/client";
import { loadFx, toUsdMinor, type FxTable } from "./fx";

export type RevenueRow = { amountMinor: number; currency: string; industry: string; country: string; services: string[] };
export type LeadRow = { source: string | null; becameClient: boolean };
export type Breakdown = { key: string; usdMinor: number; share: number }[];

function breakdown(map: Map<string, number>): Breakdown {
  const total = [...map.values()].reduce((a, b) => a + b, 0);
  return [...map.entries()]
    .map(([key, usdMinor]) => ({ key, usdMinor, share: total ? usdMinor / total : 0 }))
    .sort((a, b) => b.usdMinor - a.usdMinor || a.key.localeCompare(b.key));
}

const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);

/**
 * Pure maths for the Reports page (unit-tested).
 * Revenue = payments received, converted to USD. A payment on a project with several
 * services is split evenly between them (rounding remainder goes to the first).
 */
export function computeReport(payments: RevenueRow[], leads: LeadRow[], quotes: { status: string }[], fx: FxTable) {
  const byIndustry = new Map<string, number>(), byCountry = new Map<string, number>(), byService = new Map<string, number>();
  const unconverted: Record<string, number> = {};
  let totalUsd = 0;
  for (const p of payments) {
    const usd = toUsdMinor(p.amountMinor, p.currency, fx);
    if (usd === null) { unconverted[p.currency] = (unconverted[p.currency] ?? 0) + p.amountMinor; continue; }
    totalUsd += usd;
    add(byIndustry, p.industry, usd);
    add(byCountry, p.country, usd);
    const services = p.services.length ? p.services : ["(no service recorded)"];
    const each = Math.floor(usd / services.length);
    services.forEach((s, i) => add(byService, s, each + (i === 0 ? usd - each * services.length : 0)));
  }

  const sources = new Map<string, { leads: number; clients: number }>();
  for (const l of leads) {
    const k = l.source?.trim() || "(not recorded)";
    const s = sources.get(k) ?? { leads: 0, clients: 0 };
    s.leads++; if (l.becameClient) s.clients++;
    sources.set(k, s);
  }
  const leadSources = [...sources.entries()].map(([key, v]) => ({ key, ...v, rate: v.leads ? v.clients / v.leads : 0 })).sort((a, b) => b.leads - a.leads);

  const converted = leads.filter((l) => l.becameClient).length;
  const decided = quotes.filter((q) => ["SENT", "ACCEPTED", "DECLINED", "EXPIRED"].includes(q.status));
  const accepted = quotes.filter((q) => q.status === "ACCEPTED").length;

  return {
    totalUsd,
    unconverted,
    byIndustry: breakdown(byIndustry),
    byCountry: breakdown(byCountry),
    byService: breakdown(byService),
    leadSources,
    leads: leads.length,
    leadToClient: leads.length ? converted / leads.length : 0,
    quotesSent: decided.length,
    quoteAcceptance: decided.length ? accepted / decided.length : 0,
  };
}

export async function loadReport(db: PrismaClient, from: Date, to: Date) {
  const [payments, enquiries, quotes, fx] = await Promise.all([
    db.payment.findMany({
      where: { status: "SUCCEEDED", deletedAt: null, receivedAt: { gte: from, lt: to } },
      select: { amountMinor: true, currency: true, invoice: { select: { client: { select: { industry: true, country: true } }, project: { select: { serviceSlugs: true } } } } },
    }),
    db.enquiry.findMany({ where: { deletedAt: null, createdAt: { gte: from, lt: to } }, select: { source: true, clientId: true } }),
    db.quote.findMany({ where: { deletedAt: null, createdAt: { gte: from, lt: to } }, select: { status: true } }),
    loadFx(db),
  ]);
  return computeReport(
    payments.map((p) => ({
      amountMinor: p.amountMinor, currency: p.currency,
      industry: p.invoice.client.industry, country: p.invoice.client.country, services: p.invoice.project?.serviceSlugs ?? [],
    })),
    enquiries.map((e) => ({ source: e.source, becameClient: !!e.clientId })),
    quotes,
    fx,
  );
}
