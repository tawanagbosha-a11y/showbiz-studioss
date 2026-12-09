import type { Metadata } from "next";
import { Badge } from "@/components/ui/Stamp";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CtaBand } from "@/components/site/CtaBand";
import { PageHero } from "@/components/site/PageHero";
import { services } from "@/content/site-content";
import { getPublicRates, getPublicSetting } from "@/lib/data/public";
import { formatMoney } from "@/lib/money";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Published starting prices for branding, sports kits, lookbooks, social media and brand refresh projects.",
  alternates: { canonical: "/pricing" },
};

// Every number on this page comes from the rates + settings tables. Nothing is hard-coded.
export default async function PricingPage() {
  const [rates, depositPercent, validityDays] = await Promise.all([
    getPublicRates(),
    getPublicSetting<number>("depositPercent", 0),
    getPublicSetting<number>("quoteValidityDays", 0),
  ]);
  const anyPlaceholder = rates.some((r) => r.isPlaceholder);
  const extraRevision = rates.find((r) => r.code === "extra-revision");
  const rush = rates.find((r) => r.code === "rush-fee");

  return (
    <>
      <PageHero
        eyebrow="Pricing"
        title="Clear prices, published."
        intro="Starting prices in US dollars. Your quote shows the exact total in your currency before you pay anything."
        actions={<Button href="/quote" size="lg">Get an exact quote</Button>}
      />

      {anyPlaceholder && (
        <div role="note" className="border-y-2 border-dashed border-warning bg-abyss py-4">
          <p className="container-site text-sm font-semibold text-warning">
            Prices shown are placeholders for testing and are not real offers. Final rates will be published before launch.
          </p>
        </div>
      )}

      <Section tone="navy" aria-labelledby="prices-title">
        <SectionHeader id="prices-title" eyebrow="Starting from" title="Services." />
        {rates.length === 0 ? (
          <p className="text-muted">Prices are being updated. <a href="/quote" className="text-sky underline">Request a quote</a> and we&apos;ll send exact figures.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((s) => {
              const rate = rates.find((r) => r.serviceSlug === s.slug);
              if (!rate) return null;
              return (
                <li key={s.slug} className="flex flex-col gap-4 rounded-sm border border-line bg-royal/50 p-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="heading text-h3 text-ice">{s.name}</h3>
                    {rate.isPlaceholder && <Badge tone="placeholder">Placeholder</Badge>}
                  </div>
                  <p>
                    <span className="text-sm text-muted">From </span>
                    <span className="font-display text-4xl text-sky">{formatMoney(rate.priceUsdMinor)}</span>
                  </p>
                  <p className="text-sm text-muted">{s.short}</p>
                  {rate.revisionLimit != null && (
                    <p className="text-sm text-mist">Includes {rate.revisionLimit} revision round{rate.revisionLimit === 1 ? "" : "s"}</p>
                  )}
                  <Button href={`/quote?service=${s.slug}`} variant="secondary" size="sm" className="mt-auto self-start">Quote this</Button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section tone="midnight" aria-labelledby="terms-title">
        <SectionHeader id="terms-title" eyebrow="The fine print, up front" title="How payment works." />
        <dl className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Deposit", depositPercent ? `${depositPercent}% to book your slot. The balance is due on delivery.` : "Shown on your quote."],
            ["Quote validity", validityDays ? `Quotes are valid for ${validityDays} days.` : "Shown on your quote."],
            ["Extra revisions", extraRevision ? `${formatMoney(extraRevision.priceUsdMinor)} per extra round, beyond what's included.` : "Shown on your quote."],
            ["Rush jobs", rush ? `From ${formatMoney(rush.priceUsdMinor)} when you need it faster than standard.` : "Ask us."],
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
