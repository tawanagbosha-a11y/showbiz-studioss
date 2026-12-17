import { Suspense } from "react";
import { Badge } from "@/components/ui/Stamp";
import { Checkbox, Input, Select } from "@/components/ui/Field";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin/session";
import { AdminForm } from "../AdminForm";
import { formatMoney } from "@/lib/money";
import { onlineProvider } from "@/lib/payments/online";
import { loadPaymentSettings, withFee } from "@/lib/payments/settings";
import { createRate, savePaymentFees, saveBusinessTerms, saveCountry, saveCurrency, saveService, updateRate } from "./actions";

const kinds = [
  { value: "BASE", label: "Service price" },
  { value: "PACKAGE", label: "Package" },
  { value: "ADDON", label: "Add-on" },
  { value: "RUSH_FEE", label: "Rush fee" },
  { value: "EXTRA_REVISION", label: "Extra revision" },
];
const industries = [{ value: "", label: "All industries" }, { value: "SPORTS", label: "Sports" }, { value: "FASHION", label: "Fashion" }, { value: "CORPORATE", label: "Corporate" }, { value: "OTHER", label: "Other" }];
const usd = (minor: number) => (minor / 100).toFixed(minor % 100 ? 2 : 0);

function Panel({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-12 first:border-t-0 first:pt-0">
      <h2 className="heading text-h2">{title}</h2>
      {intro && <p className="mb-6 mt-2 max-w-[65ch] text-muted">{intro}</p>}
      {children}
    </section>
  );
}

function RateFields({ r }: { r?: { name: string; description: string | null; priceUsdMinor: number; percentBps: number | null; allowQuantity: boolean; maxQuantity: number; revisionLimit: number | null; active: boolean; isPlaceholder: boolean; priceIsFrom: boolean } }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Input label="Name (shown to clients)" name="name" required defaultValue={r?.name} className="sm:col-span-2" />
      <Input label="Price (USD)" name="priceUsd" inputMode="decimal" required defaultValue={r ? usd(r.priceUsdMinor) : "0"} hint="Flat price" />
      <Input label="Or % of project" name="percent" inputMode="decimal" defaultValue={r?.percentBps != null ? String(r.percentBps / 100) : ""} hint="Leave empty for flat price" />
      <Input label="Description" name="description" defaultValue={r?.description ?? ""} className="sm:col-span-2 lg:col-span-4" />
      <Input label="Revision rounds included" name="revisionLimit" inputMode="numeric" defaultValue={r?.revisionLimit != null ? String(r.revisionLimit) : ""} />
      <Input label="Max quantity" name="maxQuantity" inputMode="numeric" defaultValue={String(r?.maxQuantity ?? 1)} />
      <div className="flex flex-col justify-end gap-3 sm:col-span-2">
        <Checkbox name="allowQuantity" defaultChecked={r?.allowQuantity} label="Client can choose a quantity (priced each)" />
        <Checkbox name="active" defaultChecked={r?.active ?? true} label="Active (shown on site and in quotes)" />
        <Checkbox name="isPlaceholder" defaultChecked={r?.isPlaceholder ?? false} label="Placeholder price (flagged to clients)" />
        <Checkbox name="priceIsFrom" defaultChecked={r?.priceIsFrom ?? false} label={"Starting price (shown as \"From $…\")"} />
      </div>
    </div>
  );
}

async function RatesAdmin() {
  await requireAdmin();
  const [rates, services, settings, pay] = await Promise.all([
    db.rate.findMany({ where: { deletedAt: null }, include: { service: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.service.findMany({ where: { deletedAt: null }, orderBy: { sortOrder: "asc" } }),
    db.setting.findMany(),
    loadPaymentSettings(db),
  ]);
  const provider = onlineProvider();
  const s = Object.fromEntries(settings.map((x) => [x.key, x.value])) as Record<string, unknown>;
  const currencies = (s.currencies ?? {}) as Record<string, { rate: number; placeholder: boolean }>;
  const countryCurrency = (s.countryCurrency ?? {}) as Record<string, string>;
  const tax = (s.taxByCountry ?? {}) as Record<string, { name: string; rateBps: number }>;
  const countries = [...new Set([...Object.keys(countryCurrency), ...Object.keys(tax)])].sort();
  const serviceOptions = [{ value: "", label: "No service (global)" }, ...services.map((x) => ({ value: x.slug, label: x.name }))];

  return (
    <>
      <Panel title="Deposit & quotes" intro="Used on every quote and invoice.">
        <AdminForm action={saveBusinessTerms} className="max-w-xl">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Deposit (%)" name="depositPercent" inputMode="numeric" defaultValue={String(s.depositPercent ?? 50)} />
            <Input label="Quote valid for (days)" name="quoteValidityDays" inputMode="numeric" defaultValue={String(s.quoteValidityDays ?? 3)} />
          </div>
        </AdminForm>
      </Panel>

      <Panel title="Online payment fees" intro={`Paynow's charge per payment (check your merchant agreement). ${provider ? `Online payments are ON (Paynow, ${provider.currencies.join("/")}).` : "Online payments are OFF until the Paynow keys are added on the server (see README)."}`}>
        <AdminForm action={savePaymentFees} className="max-w-2xl">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="EcoCash / OneMoney fee (%)" name="mobilePct" inputMode="decimal" defaultValue={String(pay.mobile.bps / 100)} />
            <Input label="Mobile fixed fee (USD)" name="mobileFixed" inputMode="decimal" defaultValue={usd(pay.mobile.fixedMinor)} />
            <Input label="Card fee (%)" name="cardPct" inputMode="decimal" defaultValue={String(pay.card.bps / 100)} />
            <Input label="Card fixed fee (USD)" name="cardFixed" inputMode="decimal" defaultValue={usd(pay.card.fixedMinor)} />
            <Checkbox name="clientPaysFee" defaultChecked={pay.clientPaysFee} label="Client pays the fee (added on top at checkout, so you receive the full invoice)" className="sm:col-span-2" />
          </div>
          <p className="text-sm text-muted">Example: a $250 deposit by EcoCash costs the client {formatMoney(withFee(25_000, pay, "mobile").totalMinor, "USD")}; by card {formatMoney(withFee(25_000, pay, "card").totalMinor, "USD")}.</p>
        </AdminForm>
      </Panel>

      <Panel title="Prices" intro="Every price on the website and in quotes comes from here. Changes go live immediately. Old quotes keep the price they were issued with.">
        <ul className="flex flex-col gap-6">
          {rates.map((r) => (
            <li key={r.id} className="rounded-sm border border-line bg-midnight p-5">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <code className="text-xs text-muted">{r.code}</code>
                <Badge tone="sky">{kinds.find((k) => k.value === r.kind)?.label}</Badge>
                {r.service && <Badge tone="electric">{r.service.name}</Badge>}
                {!r.active && <Badge tone="placeholder">Inactive</Badge>}
                {r.isPlaceholder && <Badge tone="placeholder">Placeholder</Badge>}
              </div>
              <AdminForm action={updateRate}>
                <input type="hidden" name="id" value={r.id} />
                <RateFields r={r} />
              </AdminForm>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Add a price" intro="A new service price, package, add-on, rush fee or extra-revision price.">
        <AdminForm action={createRate} submit="Add price" className="rounded-sm border border-dashed border-line p-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Code" name="code" required hint="e.g. social-pack-10 (never changes)" />
            <Select label="Type" name="kind" options={kinds} />
            <Select label="Service" name="serviceSlug" options={serviceOptions} />
          </div>
          <RateFields />
        </AdminForm>
      </Panel>

      <Panel title="Services" intro="A service with no active price shows as “priced on request”.">
        <ul className="flex flex-col gap-3">
          {[...services, null].map((x) => (
            <li key={x?.id ?? "new"} className={x ? "rounded-sm border border-line bg-midnight p-4" : "rounded-sm border border-dashed border-line p-4"}>
              <AdminForm action={saveService} submit={x ? "Save" : "Add service"}>
                <div className="grid gap-4 sm:grid-cols-[1fr_1.5fr_1fr_auto] sm:items-end">
                  {x ? <><input type="hidden" name="slug" value={x.slug} /><Input label="Code" name="_slug" defaultValue={x.slug} disabled /></> : <Input label="Code" name="slug" required hint="e.g. photography" />}
                  <Input label="Name" name="name" required defaultValue={x?.name} />
                  <Select label="Industry" name="industry" options={industries} defaultValue={x?.industry ?? ""} />
                  <Checkbox name="active" defaultChecked={x?.active ?? true} label="Active" className="pb-3" />
                </div>
              </AdminForm>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Currencies" intro="Prices are set in US dollars. Set how much 1 USD is worth in each currency. Untick “placeholder” once the rate is real.">
        <ul className="flex flex-col gap-3">
          {[...Object.entries(currencies), ["", { rate: 1, placeholder: true }] as const].map(([c, v]) => (
            <li key={c || "new"} className={c ? "rounded-sm border border-line bg-midnight p-4" : "rounded-sm border border-dashed border-line p-4"}>
              <AdminForm action={saveCurrency} submit={c ? "Save" : "Add currency"}>
                <div className="grid gap-4 sm:grid-cols-[8rem_1fr_auto_auto] sm:items-end">
                  {c ? <><input type="hidden" name="code" value={c} /><Input label="Currency" name="_code" defaultValue={c} disabled /></> : <Input label="Currency" name="code" required hint="e.g. KES" />}
                  <Input label={`1 USD =`} name="rate" inputMode="decimal" defaultValue={String(v.rate)} disabled={c === "USD"} />
                  {c === "USD" && <input type="hidden" name="rate" value="1" />}
                  <Checkbox name="placeholder" defaultChecked={v.placeholder} label="Placeholder" className="pb-3" />
                  {c && c !== "USD" && <Checkbox name="remove" label="Remove" className="pb-3" />}
                </div>
              </AdminForm>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Countries & tax" intro="Each country's default display currency and tax. Tax is 0% until confirmed with your accountant.">
        <ul className="flex flex-col gap-3">
          {[...countries, ""].map((c) => (
            <li key={c || "new"} className={c ? "rounded-sm border border-line bg-midnight p-4" : "rounded-sm border border-dashed border-line p-4"}>
              <AdminForm action={saveCountry} submit={c ? "Save" : "Add country"}>
                <div className="grid gap-4 sm:grid-cols-4 sm:items-end">
                  {c ? <><input type="hidden" name="country" value={c} /><Input label="Country" name="_country" defaultValue={c} disabled /></> : <Input label="Country" name="country" required hint="e.g. KE" />}
                  <Select label="Currency" name="currency" options={Object.keys(currencies).map((k) => ({ value: k, label: k }))} defaultValue={countryCurrency[c] ?? "USD"} />
                  <Input label="Tax name" name="taxName" defaultValue={tax[c]?.name ?? "VAT"} />
                  <Input label="Tax (%)" name="taxPercent" inputMode="decimal" defaultValue={String((tax[c]?.rateBps ?? 0) / 100)} />
                </div>
              </AdminForm>
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}

export default function RatesAdminPage() {
  return (
    <Section tone="navy">
      <SectionHeader level={1} eyebrow="Admin" title="Rates & pricing" intro="The one place prices live." />
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <RatesAdmin />
      </Suspense>
    </Section>
  );
}
