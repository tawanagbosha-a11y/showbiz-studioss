import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { PageHero } from "@/components/site/PageHero";
import { QuoteWizard } from "@/components/site/QuoteWizard";
import { getPricingConfig, getServiceOptions } from "@/lib/pricing/config";

export const metadata: Metadata = {
  title: "Get a quote",
  description: "Build your quote in two minutes: pick your services, see the live price in your currency, and get a written quote from Showbiz Studios.",
  alternates: { canonical: "/quote" },
};

const INDUSTRIES = ["SPORTS", "FASHION", "CORPORATE", "OTHER"];
const COUNTRIES = ["ZW", "ZA", "BW", "ZM", "NA", "MZ"];

/** Best guess at the visitor's country: hosting geo headers first, then browser language (en-ZA → ZA). */
function guessCountry(h: Headers): string {
  const geo = (h.get("cf-ipcountry") ?? h.get("x-vercel-ip-country") ?? "").toUpperCase();
  if (COUNTRIES.includes(geo)) return geo;
  const lang = h.get("accept-language") ?? "";
  for (const m of lang.matchAll(/[a-z]{2,3}-([A-Z]{2})/gi)) {
    const c = m[1].toUpperCase();
    if (COUNTRIES.includes(c)) return c;
  }
  return geo && geo !== "XX" ? "OTHER" : "ZW";
}

// Prefill from links like /quote?industry=SPORTS&service=animation
async function Wizard({ searchParams }: { searchParams: PageProps<"/quote">["searchParams"] }) {
  const [sp, config, services, h] = await Promise.all([searchParams, getPricingConfig(), getServiceOptions(), headers()]);
  const industry = typeof sp.industry === "string" && INDUSTRIES.includes(sp.industry) ? sp.industry : "";
  const service = typeof sp.service === "string" ? sp.service : "";
  return <QuoteWizard config={config} services={services} defaultIndustry={industry} defaultService={service} defaultCountry={guessCountry(h)} />;
}

export default function QuotePage(props: PageProps<"/quote">) {
  return (
    <>
      <PageHero
        eyebrow="Get a quote"
        title="Build your quote."
        intro="Pick your services and see the price live, in your currency. Submit and you get a written quote with a PDF straight away."
      />
      <Section tone="navy" aria-label="Quote builder">
        <Suspense fallback={<p className="text-muted">Loading the quote builder…</p>}>
          <Wizard searchParams={props.searchParams} />
        </Suspense>
      </Section>
    </>
  );
}
