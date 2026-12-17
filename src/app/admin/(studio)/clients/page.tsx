import Link from "next/link";
import { Suspense } from "react";
import type { Prisma } from "@prisma/client";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { balanceDue } from "@/lib/portal/billing";
import { formatMoney } from "@/lib/money";
import { AdminForm } from "../AdminForm";
import { resendWelcome } from "../leads/actions";
import { Empty, fmtDate, INDUSTRIES, Loading, PageTitle } from "../ui";

const input = "rounded-xs border-2 border-line bg-navy px-3 py-2 text-base text-mist focus:border-electric focus:outline-none";

async function Clients({ searchParams }: { searchParams: PageProps<"/admin/clients">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : "");
  const q = one("q"), tag = one("tag").toLowerCase(), industry = one("industry"), country = one("country").toUpperCase();

  const where: Prisma.ClientWhereInput = { deletedAt: null };
  if (q) {
    const digits = q.replace(/\D/g, "");
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { company: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { clientId: { contains: q, mode: "insensitive" } },
      ...(digits.length >= 4 ? [{ phone: { contains: digits } }, { whatsapp: { contains: digits } }] : []),
    ];
  }
  if (tag) where.tags = { has: tag };
  if (INDUSTRIES.some((i) => i.value === industry)) where.industry = industry as never;
  if (/^[A-Z]{2}$/.test(country)) where.country = country;

  const [clients, allTags] = await Promise.all([
    db.client.findMany({
      where, orderBy: { createdAt: "desc" }, take: 200,
      include: {
        user: { select: { lastLoginAt: true } },
        _count: { select: { projects: true, quotes: true } },
        invoices: { where: { deletedAt: null }, select: { id: true, type: true, status: true, amountMinor: true, taxMinor: true, currency: true, payments: { where: { deletedAt: null }, select: { status: true, amountMinor: true } } } },
      },
    }),
    db.client.findMany({ where: { deletedAt: null }, select: { tags: true } }),
  ]);
  const tags = [...new Set(allTags.flatMap((c) => c.tags))].sort();
  const outbox = await db.emailOutbox.findMany({ where: { idempotencyKey: { in: clients.map((c) => `welcome:${c.id}`) } } });
  const welcome = new Map(outbox.map((o) => [o.idempotencyKey, o.status]));

  return (
    <>
      <form role="search" className="mb-6 flex flex-wrap items-end gap-3" action="/admin/clients">
        <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1 text-sm font-semibold text-ice">Search
          <input name="q" defaultValue={q} placeholder="Name, email, SBZ-…, phone, company" className={input} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ice">Industry
          <select name="industry" defaultValue={industry} className={input}><option value="">All</option>{INDUSTRIES.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ice">Country
          <input name="country" defaultValue={country} maxLength={2} size={4} placeholder="ZW" className={input} />
        </label>
        {tags.length > 0 && (
          <label className="flex flex-col gap-1 text-sm font-semibold text-ice">Tag
            <select name="tag" defaultValue={tag} className={input}><option value="">All</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>
          </label>
        )}
        <button className="rounded-xs bg-electric px-4 py-2.5 text-sm font-bold uppercase tracking-widest text-midnight">Search</button>
        {(q || tag || industry || country) && <Link href="/admin/clients" className="py-2.5 text-sm text-sky underline">Clear</Link>}
      </form>
      <p className="mb-4 text-sm text-muted">{clients.length} {clients.length === 1 ? "client" : "clients"}{clients.length === 200 && " (first 200: narrow the search)"}</p>
      {clients.length === 0 ? <Empty>No clients match.</Empty> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {clients.map((c) => {
            const w = welcome.get(`welcome:${c.id}`);
            const owed = Object.entries(balanceDue(c.invoices)).map(([cur, m]) => formatMoney(m, cur)).join(" · ");
            return (
              <li key={c.id} className="flex min-w-0 flex-col gap-2 rounded-sm border border-line bg-midnight p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/clients/${c.clientId}`} className="font-mono text-lg font-bold tracking-widest text-sky hover:underline">{c.clientId}</Link>
                  <Badge tone="sky">{c.industry}</Badge>
                  {c.tags.map((t) => <Badge key={t} tone="electric">{t}</Badge>)}
                  {w !== "SENT" && w !== "LOGGED" && <Badge tone="placeholder">Welcome: {w ?? "not sent"}</Badge>}
                </div>
                <h2 className="heading text-h3"><Link href={`/admin/clients/${c.clientId}`} className="text-ice hover:underline">{c.name}</Link>{c.company && <span className="text-muted"> · {c.company}</span>}</h2>
                <p className="text-sm text-muted [overflow-wrap:anywhere]">{c.email}{c.phone && ` · ${c.phone}`} · {c.city ? `${c.city}, ` : ""}{c.country} · {c.currency}</p>
                <p className="text-xs text-muted">
                  Since {fmtDate.format(c.createdAt)} · {c._count.projects} projects · {c._count.quotes} quotes · {c.user?.lastLoginAt ? `last portal visit ${fmtDate.format(c.user.lastLoginAt)}` : "never signed in"}
                  {owed && <span className="text-warning"> · owes {owed}</span>}
                </p>
                {w !== "SENT" && w !== "LOGGED" && (
                  <AdminForm action={resendWelcome} submit="Send welcome email"><input type="hidden" name="clientId" value={c.id} /></AdminForm>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export default function ClientsPage(props: PageProps<"/admin/clients">) {
  return (
    <Section tone="navy">
      <PageTitle title="Clients" intro="Every client with their ID. Search by name, email, client ID, phone or company; open a client for their full profile and history." />
      <Suspense fallback={<Loading />}><Clients searchParams={props.searchParams} /></Suspense>
    </Section>
  );
}
