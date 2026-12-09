import type { Metadata } from "next";
import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { PageHero } from "@/components/site/PageHero";
import { services } from "@/content/site-content";

export const metadata: Metadata = {
  title: "Get a quote",
  description: "Tell us about your project and get a clear, written quote from Showbiz Studios.",
  alternates: { canonical: "/quote" },
};

const serviceOptions = services.map((s) => ({ slug: s.slug, name: s.name }));
const industries = ["SPORTS", "FASHION", "CORPORATE", "OTHER"];

// Prefill from links like /quote?industry=SPORTS&service=sports-kits
async function PrefilledForm({ searchParams }: { searchParams: PageProps<"/quote">["searchParams"] }) {
  const sp = await searchParams;
  const industry = typeof sp.industry === "string" && industries.includes(sp.industry) ? sp.industry : "";
  const service = typeof sp.service === "string" && services.some((s) => s.slug === sp.service) ? [sp.service] : [];
  return <EnquiryForm variant="quote" services={serviceOptions} defaultIndustry={industry} defaultServices={service} />;
}

export default function QuotePage(props: PageProps<"/quote">) {
  return (
    <>
      <PageHero
        eyebrow="Get a quote"
        title="Tell us what you need."
        intro="Takes about two minutes. We'll come back with a written quote based on our published rates, valid for a fixed period, with no obligation."
      />
      <Section tone="navy" aria-label="Quote request form">
        <div className="max-w-3xl">
          <Suspense fallback={<EnquiryForm variant="quote" services={serviceOptions} />}>
            <PrefilledForm searchParams={props.searchParams} />
          </Suspense>
        </div>
      </Section>
    </>
  );
}
