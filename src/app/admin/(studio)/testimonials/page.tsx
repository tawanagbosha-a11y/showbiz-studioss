import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { AdminForm } from "../AdminForm";
import { ClientRef, Empty, fmtDate, Loading, PageTitle } from "../ui";
import { setFeatured } from "./actions";

async function Reviews() {
  await requireAdmin();
  const reviews = await db.review.findMany({
    where: { deletedAt: null },
    orderBy: [{ featuredAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
    include: { client: { select: { clientId: true, name: true } }, project: { select: { code: true, title: true } } },
  });
  if (reviews.length === 0) return <Empty>No reviews yet. Clients are invited to leave one when a project is delivered.</Empty>;
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {reviews.map((r) => (
        <li key={r.id} className="flex min-w-0 flex-col gap-3 rounded-sm border border-line bg-midnight p-5">
          <div className="flex flex-wrap items-center gap-2">
            {r.featuredAt ? <Badge tone="ice">On website</Badge> : r.approvedForPublicAt ? <Badge tone="sky">May publish</Badge> : <Badge tone="placeholder">Private</Badge>}
            <span className="text-sky" aria-label={`${r.rating} out of 5 stars`}>{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></span>
            <span className="text-xs text-muted">{fmtDate.format(r.createdAt)}</span>
          </div>
          {r.body ? <blockquote className="text-mist">“{r.body}”</blockquote> : <p className="text-sm text-muted">Stars only, no comment.</p>}
          <p className="text-sm text-muted">Credit: <span className="text-ice">{r.displayName || "(no name given)"}</span></p>
          <p className="flex flex-wrap gap-x-3 text-sm"><ClientRef clientId={r.client.clientId} name={r.client.name} /><Link className="font-mono text-sky hover:underline" href={`/admin/projects/${r.project.code}`}>{r.project.code}</Link></p>
          {r.approvedForPublicAt ? (
            <AdminForm action={setFeatured} submit={r.featuredAt ? "Remove from website" : "Show on website"}>
              <input type="hidden" name="id" value={r.id} /><input type="hidden" name="feature" value={r.featuredAt ? "0" : "1"} />
            </AdminForm>
          ) : (
            <p className="text-xs text-muted">The client kept this private. It can never be published.</p>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function TestimonialsPage() {
  return (
    <Section tone="navy">
      <PageTitle title="Testimonials" intro="Reviews clients leave after delivery. Only reviews the client agreed to publish can go on the website; the client's own words are never edited." />
      <Suspense fallback={<Loading />}><Reviews /></Suspense>
    </Section>
  );
}
