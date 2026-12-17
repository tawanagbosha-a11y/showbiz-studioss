import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { findDuplicateClients } from "@/lib/clients/onboard";
import { formatMoney } from "@/lib/money";
import { AdminForm } from "../AdminForm";
import { approveLead } from "./actions";

const dt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const statusTone = { NEW: "ice", CONTACTED: "sky", QUOTED: "electric", CONVERTED: "sky", CLOSED: "placeholder" } as const;

async function Leads() {
  await requireAdmin();
  const leads = await db.enquiry.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { client: { select: { clientId: true } }, quotes: { select: { number: true, totalMinor: true, currency: true, status: true } } },
  });
  if (leads.length === 0) return <p className="text-muted">No leads yet. They appear here when someone sends an enquiry or builds a quote.</p>;

  const dupes = await Promise.all(leads.map((l) => (l.clientId ? [] : findDuplicateClients(db, { email: l.email, phone: l.phone, country: l.country }))));

  return (
    <ul className="flex flex-col gap-4">
      {leads.map((l, i) => (
        <li key={l.id} className="rounded-sm border border-line bg-midnight p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge tone={statusTone[l.status]}>{l.status}</Badge>
                <Badge tone="sky">{l.industry}</Badge>
                {l.client && <Badge tone="ice">{l.client.clientId}</Badge>}
                <span className="text-xs text-muted">{dt.format(l.createdAt)}</span>
              </div>
              <h2 className="heading text-h3 text-ice">{l.name}{l.company && <span className="text-muted"> · {l.company}</span>}</h2>
              <p className="text-sm text-muted [overflow-wrap:anywhere]">
                {l.email}{l.phone && ` · ${l.phone}`} · {l.city ? `${l.city}, ` : ""}{l.country}
                {l.socialHandles.length > 0 && ` · ${l.socialHandles.join(" ")}`}
              </p>
              {l.services.length > 0 && <p className="mt-1 text-sm text-mist">Wants: {l.services.join(", ")}</p>}
              {l.quotes.map((q) => (
                <p key={q.number} className="mt-1 text-sm text-sky">{q.number} · {formatMoney(q.totalMinor, q.currency)} · {q.status}</p>
              ))}
              {l.message && <p className="mt-2 max-w-[70ch] text-sm text-muted">“{l.message}”</p>}
              {dupes[i].length > 0 && (
                <p className="mt-2 text-sm font-semibold text-warning">
                  Possible existing client: {dupes[i].map((d) => `${d.clientId} ${d.name} (same ${d.reason})`).join("; ")}. Approving will link to it.
                </p>
              )}
            </div>
            {!l.clientId || l.status !== "CONVERTED" ? (
              <AdminForm action={approveLead} submit={dupes[i].length ? "Link to client" : "Approve → client"}>
                <input type="hidden" name="enquiryId" value={l.id} />
              </AdminForm>
            ) : (
              <Link href={`/admin/clients/${l.client?.clientId ?? ""}`} className="text-sm text-sky underline">View client</Link>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function LeadsPage() {
  return (
    <Section tone="navy">
      <SectionHeader level={1} eyebrow="Admin" title="Leads" intro="Enquiries and quote requests, newest first. Approve a lead to make them a client: they get an ID and a welcome email." />
      <Suspense fallback={<p className="text-muted">Loading…</p>}><Leads /></Suspense>
    </Section>
  );
}
