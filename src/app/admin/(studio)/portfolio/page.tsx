import { Suspense } from "react";
import { Badge } from "@/components/ui/Stamp";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/Field";
import { Section } from "@/components/ui/Section";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { AdminForm } from "../AdminForm";
import { Empty, fmtDate, INDUSTRIES, Loading, PageTitle, Panel } from "../ui";
import { deletePortfolioItem, savePortfolioItem } from "./actions";

type Item = Awaited<ReturnType<typeof db.portfolioItem.findMany>>[number];

function ItemFields({ item, services }: { item?: Item; services: { slug: string; name: string }[] }) {
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Title" name="title" required defaultValue={item?.title} />
        <Input label="Client (as they want to be named)" name="clientName" required defaultValue={item?.clientName} />
        <Select label="Industry" name="industry" defaultValue={item?.industry ?? "SPORTS"} options={INDUSTRIES} />
        <Input label="Order (lower shows first)" name="sortOrder" inputMode="numeric" defaultValue={String(item?.sortOrder ?? 0)} />
        <Textarea label="Summary" name="summary" required rows={2} defaultValue={item?.summary} className="sm:col-span-2" />
        <Input label={item?.coverImageKey ? "Replace cover image" : "Cover image"} name="cover" type="file" accept=".jpg,.jpeg,.png,.webp,.gif" />
        <Input label="Describe the image (alt text)" name="coverAlt" defaultValue={item?.coverAlt ?? ""} hint="For screen readers, e.g. Navy and gold hockey kit on a mannequin" />
        <Input label="Web address (slug)" name="slug" defaultValue={item?.slug ?? ""} hint="Leave empty to make one from the title" />
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ice">Services</legend>
        <div className="grid gap-2 sm:grid-cols-2">{services.map((s) => <Checkbox key={s.slug} name="services" value={s.slug} defaultChecked={item?.services.includes(s.slug)} label={s.name} />)}</div>
      </fieldset>
      <Checkbox name="clientApproved" defaultChecked={!!item?.clientApprovedAt}
        label={<>The client approved this for our public website, in writing{item?.clientApprovedAt && <span className="text-muted"> (recorded {fmtDate.format(item.clientApprovedAt)})</span>}</>} />
      <Checkbox name="published" defaultChecked={item?.published} label="Show it on the website" />
    </>
  );
}

async function Portfolio() {
  await requireAdmin();
  const [items, services] = await Promise.all([
    db.portfolioItem.findMany({ where: { deletedAt: null }, orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }] }),
    db.service.findMany({ where: { deletedAt: null }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true } }),
  ]);
  return (
    <div className="flex flex-col gap-6">
      {items.length === 0 ? <Empty>No portfolio items yet. The website shows marked placeholder slots until you add real, approved work.</Empty> : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {items.map((it) => (
            <li key={it.id} className="flex min-w-0 flex-col gap-3 rounded-sm border border-line bg-midnight p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={it.published && it.clientApprovedAt ? "ice" : "placeholder"}>{it.published && it.clientApprovedAt ? "Live" : "Hidden"}</Badge>
                {!it.clientApprovedAt && <Badge tone="placeholder">No client approval</Badge>}
                {it.coverImageKey
                  ? <a href={`/media/portfolio/${it.id}`} target="_blank" rel="noopener" className="text-sm text-sky underline">View cover</a>
                  : <span className="text-sm text-muted">no cover image</span>}
              </div>
              <details>
                <summary className="cursor-pointer heading text-h3 text-ice">{it.title} <span className="text-base font-normal text-muted">· {it.clientName}</span></summary>
                <AdminForm action={savePortfolioItem} className="mt-4"><ItemFields item={it} services={services} /></AdminForm>
                <AdminForm action={deletePortfolioItem} submit="Remove item" className="mt-4 border-t border-line pt-4"><input type="hidden" name="id" value={it.id} /></AdminForm>
              </details>
            </li>
          ))}
        </ul>
      )}
      <Panel title="Add work" intro="Never add work without the client's written OK. Unapproved items stay hidden, whatever you tick.">
        <AdminForm action={savePortfolioItem} submit="Add item" resetOnSuccess><ItemFields services={services} /></AdminForm>
      </Panel>
    </div>
  );
}

export default function PortfolioAdminPage() {
  return (
    <Section tone="navy">
      <PageTitle title="Portfolio" intro="The work shown on the home, industry and work pages. Only items that are published and client-approved appear." />
      <Suspense fallback={<Loading />}><Portfolio /></Suspense>
    </Section>
  );
}
