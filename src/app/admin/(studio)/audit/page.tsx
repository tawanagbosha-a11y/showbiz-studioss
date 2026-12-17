import Link from "next/link";
import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { Empty, fmtDateTime, Loading, PageTitle, TableWrap } from "../ui";

const PER_PAGE = 100;
const field = "rounded-xs border-2 border-line bg-navy px-3 py-2 text-base text-mist";

async function Log({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const who = sp.who === "studio" || sp.who === "client" || sp.who === "system" ? sp.who : "";
  const action = typeof sp.action === "string" ? sp.action.trim() : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(action ? { action: { contains: action } } : {}),
    ...(who === "studio" ? { actor: { role: "ADMIN" as const } } : who === "client" ? { actor: { role: "CLIENT" as const } } : who === "system" ? { actorId: null } : {}),
  };
  const rows = await db.activityLog.findMany({
    where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE + 1,
    include: { actor: { select: { email: true, role: true } } },
  });
  const more = rows.length > PER_PAGE;
  const qs = (p: number) => `/admin/audit?${new URLSearchParams({ ...(who ? { who } : {}), ...(action ? { action } : {}), page: String(p) })}`;

  return (
    <>
      <form className="mb-6 flex flex-wrap items-end gap-3" action="/admin/audit">
        <label className="flex flex-col gap-1 text-sm font-semibold text-ice">Who
          <select name="who" defaultValue={who} className={field}><option value="">Everyone</option><option value="studio">Studio</option><option value="client">Clients</option><option value="system">System</option></select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold text-ice">Action contains<input name="action" defaultValue={action} placeholder="invoice, admin.signin…" className={field} /></label>
        <button className="rounded-xs bg-electric px-4 py-2.5 text-sm font-bold uppercase tracking-widest text-midnight">Filter</button>
      </form>
      {rows.length === 0 ? <Empty>Nothing logged.</Empty> : (
        <div className="rounded-sm border border-line bg-midnight p-5"><TableWrap>
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {rows.slice(0, PER_PAGE).map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-muted">{fmtDateTime.format(r.createdAt)}</td>
                <td className="[overflow-wrap:anywhere]">{r.actor ? <>{r.actor.email} <span className="text-muted">({r.actor.role === "ADMIN" ? "studio" : "client"})</span></> : <span className="text-muted">system</span>}</td>
                <td className="font-mono text-ice">{r.action}</td>
                <td className="text-muted">{r.entityType}</td>
                <td className="max-w-[22rem] font-mono text-xs text-muted [overflow-wrap:anywhere]">{r.meta ? JSON.stringify(r.meta) : ""}</td>
                <td className="text-muted">{r.ip ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap></div>
      )}
      <nav aria-label="Pages" className="mt-6 flex gap-4 text-sm">
        {page > 1 && <Link className="text-sky underline" href={qs(page - 1)}>Newer</Link>}
        {more && <Link className="text-sky underline" href={qs(page + 1)}>Older</Link>}
      </nav>
    </>
  );
}

export default function AuditPage(props: PageProps<"/admin/audit">) {
  return (
    <Section tone="navy">
      <PageTitle title="Audit log" intro="Every admin action, sign-in and client action, newest first. Entries can't be edited or deleted from here." />
      <Suspense fallback={<Loading />}><Log searchParams={props.searchParams} /></Suspense>
    </Section>
  );
}
