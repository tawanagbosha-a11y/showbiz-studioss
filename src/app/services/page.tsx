import type { Metadata } from "next";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { CtaBand } from "@/components/site/CtaBand";
import { PageHero } from "@/components/site/PageHero";
import { ProcessSteps } from "@/components/site/ProcessSteps";
import { services } from "@/content/site-content";

export const metadata: Metadata = {
  title: "Services",
  description: "Logo and identity, print, social media content, sports kits, fashion lookbooks and corporate brand refreshes.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <PageHero eyebrow="Services" title="What we do." intro="Six core services. Mix them into one project or start with the one you need most." actions={<Button href="/pricing" variant="secondary">See pricing</Button>} />
      <Section tone="navy" aria-label="Service list">
        <ol className="flex flex-col">
          {services.map((s, i) => (
            <li key={s.slug} id={s.slug} className="grid scroll-mt-24 gap-6 border-t border-line py-10 first:border-t-0 first:pt-0 md:grid-cols-[5rem_1fr_1fr]">
              <span aria-hidden className="font-display text-5xl font-light italic text-electric">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2 className="heading text-h2">{s.name}</h2>
                <p className="mt-3 max-w-[46ch] text-muted">{s.short}</p>
                <Button href={`/quote?service=${s.slug}`} variant="ghost" className="mt-4 !px-0">Quote this service →</Button>
              </div>
              <div>
                <h3 className="eyebrow mb-3">Includes</h3>
                <ul className="flex flex-col gap-2">
                  {s.includes.map((x) => (
                    <li key={x} className="flex gap-3 text-mist"><span aria-hidden className="text-electric">✦</span>{x}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <ProcessSteps tone="midnight" />
      <CtaBand />
    </>
  );
}
