import { Suspense } from "react";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { db } from "@/lib/db";
import { AdminForm } from "../AdminForm";
import { resendWelcome } from "../leads/actions";

const d = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function Clients() {
  const clients = await db.client.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { lastLoginAt: true } }, _count: { select: { quotes: true, enquiries: true } } },
  });
  if (clients.length === 0) return <p className="text-muted">No clients yet.</p>;
  const outbox = await db.emailOutbox.findMany({ where: { idempotencyKey: { in: clients.map((c) => `welcome:${c.id}`) } } });
  const welcome = new Map(outbox.map((o) => [o.idempotencyKey, o.status]));

  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {clients.map((c) => {
        const w = welcome.get(`welcome:${c.id}`);
        return (
          <li key={c.id} className="flex flex-col gap-3 rounded-sm border border-line bg-midnight p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-bold tracking-widest text-sky">{c.clientId}</span>
              <Badge tone="sky">{c.industry}</Badge>
              <Badge tone={w === "SENT" || w === "LOGGED" ? "ice" : "placeholder"}>Welcome: {w ?? "not sent"}</Badge>
            </div>
            <h2 className="heading text-h3 text-ice">{c.name}{c.company && <span className="text-muted"> · {c.company}</span>}</h2>
            <p className="text-sm text-muted [overflow-wrap:anywhere]">{c.email}{c.phone && ` · ${c.phone}`} · {c.city ? `${c.city}, ` : ""}{c.country} · {c.currency}</p>
            <p className="text-xs text-muted">
              Client since {d.format(c.createdAt)} · {c._count.enquiries} {c._count.enquiries === 1 ? "enquiry" : "enquiries"} · {c._count.quotes} {c._count.quotes === 1 ? "quote" : "quotes"} ·{" "}
              {c.user?.lastLoginAt ? `last portal visit ${d.format(c.user.lastLoginAt)}` : "never signed in"} ·{" "}
              consent {c.consentAt ? d.format(c.consentAt) : "missing"}
            </p>
            {w !== "SENT" && w !== "LOGGED" && (
              <AdminForm action={resendWelcome} submit="Send welcome email"><input type="hidden" name="clientId" value={c.id} /></AdminForm>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default function ClientsPage() {
  return (
    <Section tone="navy">
      <SectionHeader level={1} eyebrow="Admin" title="Clients" intro="Every client, with their unique ID. Full profiles, notes and tags arrive in Stage 7." />
      <Suspense fallback={<p className="text-muted">Loading…</p>}><Clients /></Suspense>
    </Section>
  );
}
