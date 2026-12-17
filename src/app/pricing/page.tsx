import type { Metadata } from "next";
import { Badge } from "@/components/ui/Stamp";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CtaBand } from "@/components/site/CtaBand";
import { PageHero } from "@/components/site/PageHero";
import { services } from "@/content/site-content";
import { getPricingConfig, getServiceOptions } from "@/lib/pricing/config";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Published starting prices for branding, sports kits, lookbooks, social media and brand refresh projects.",
  alternates: { canonical: "/pricing" },
};

// Every number on this page comes from the rates + settings tables. Nothing is hard-coded.
export default async function PricingPage() {
  const [config, serviceOptions] = await Promise.all([getPricingConfig(), getServiceOptions()]);
  const { depositPercent, quoteValidityDays: validityDays } = config;
  const anyPlaceholder = serviceOptions.some((s) => s.rates.some((r) => r.isPlaceholder));
  const extraRevision = config.rates.find((r) => r.kind === "EXTRA_REVISION");
  const rush = config.rates.find((r) => r.kind === "RUSH_FEE");

  return (
    <>
      <PageHero
        eyebrow="Pricing"
        title="Clear prices, published."
        intro="Prices in US dollars. The quote builder shows your exact total in your own currency before you pay anything."
        actions={<Button href="/quote" size="lg">Build your quote</Button>}
      />

      {anyPlaceholder && (
        <div role="note" className="border-y-2 border-dashed border-warning bg-abyss py-4">
          <p className="container-site text-sm font-semibold text-warning">
            Prices shown are placeholders for testing and are not real offers. Final rates will be published before launch.
          </p>
        </div>
      )}

      <Section tone="navy" aria-labelledby="prices-title">
        <SectionHeader id="prices-title" eyebrow="Our rates" title="Services." />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {serviceOptions.map((svc) => {
            const copy = services.find((c) => c.slug === svc.slug);
            const main = svc.rates.find((r) => r.kind !== "ADDON");
            return (
              <li key={svc.slug} className="flex flex-col gap-4 rounded-sm border border-line bg-royal/50 p-6">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="heading text-h3 text-ice">{svc.name}</h3>
                  {main?.isPlaceholder && <Badge tone="placeholder">Placeholder</Badge>}
                </div>
                {main ? (
                  <p>
                    {main.priceIsFrom && <span className="text-sm font-semibold uppercase tracking-wide text-muted">From </span>}
                    <span className="font-display text-4xl text-sky">{formatMoney(main.priceUsdMinor)}</span>
                    {main.allowQuantity && <span className="text-sm text-muted"> each</span>}
                  </p>
                ) : (
                  <p className="font-display text-2xl italic text-sky">Priced on request</p>
                )}
                {(main?.description || copy?.short) && <p className="text-sm text-muted">{main?.description ?? copy?.short}</p>}
                {main?.revisionLimit != null && (
                  <p className="text-sm text-mist">Includes {main.revisionLimit} revision round{main.revisionLimit === 1 ? "" : "s"}</p>
                )}
                <Button href={`/quote?service=${svc.slug}`} variant="secondary" size="sm" className="mt-auto self-start">
                  {main ? "Build a quote" : "Ask for a price"}
                </Button>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section tone="midnight" aria-labelledby="terms-title">
        <SectionHeader id="terms-title" eyebrow="The fine print, up front" title="How payment works." />
        <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Deposit", `${depositPercent}% to book your slot (non-refundable). The balance is due before final files are released.`],
            ["Quote validity", `Quotes are valid for ${validityDays} days.`],
            ["Extra revisions", extraRevision ? `${formatMoney(extraRevision.priceUsdMinor)} per extra round, beyond what's included.` : "Agreed with you before any extra work starts."],
            ["Rush jobs", rush ? (rush.percentBps != null ? `+${rush.percentBps / 100}% when you need it faster than standard.` : `+${formatMoney(rush.priceUsdMinor)} when you need it faster.`) : "Tell us your deadline and we'll say what's possible."],
          ].map(([t, b]) => (
            <div key={t} className="border-l-2 border-electric pl-5">
              <dt className="heading text-h3">{t}</dt>
              <dd className="mt-2 text-muted">{b}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 max-w-[60ch] text-sm text-muted">
          We quote in US dollars and can show totals in rand, pula, kwacha, Namibian dollars, ZiG and metical. Taxes, where they apply, are shown on your quote.
        </p>
      </Section>
      <CtaBand />
    </>
  );
}
