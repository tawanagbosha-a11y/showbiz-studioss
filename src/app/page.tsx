import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Marquee } from "@/components/ui/Marquee";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { Stamp } from "@/components/ui/Stamp";
import { WhatsAppIcon } from "@/components/ui/WhatsAppButton";
import { CtaBand } from "@/components/site/CtaBand";
import { IndustryDoors } from "@/components/site/IndustryDoors";
import { JsonLd } from "@/components/site/JsonLd";
import { PortfolioGrid } from "@/components/site/PortfolioGrid";
import { ProcessSteps } from "@/components/site/ProcessSteps";
import { TrustSection } from "@/components/site/TrustSection";
import { services } from "@/content/site-content";
import { organizationJsonLd } from "@/config/seo";
import { waLink } from "@/config/business";
import { getBusiness } from "@/lib/settings/business";
import { getPortfolio } from "@/lib/data/public";
import { isMvp } from "@/config/mode";

export default async function Home() {
  const b = await getBusiness();
  const whatsappLink = () => waLink(b);
  const work = (await getPortfolio()).slice(0, 3);

  return (
    <>
      <JsonLd data={organizationJsonLd(b)} />

      {/* Hero */}
      <section aria-labelledby="hero-title" className="grain relative overflow-hidden bg-midnight">
        <div aria-hidden className="halftone absolute -right-24 -top-24 h-[36rem] w-[36rem]" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-navy to-transparent" />
        <div className="container-site relative z-10 grid items-center gap-12 pb-20 pt-16 sm:pb-28 sm:pt-24 lg:grid-cols-[1.5fr_1fr]">
          <div className="flex flex-col gap-6">
            <p className="eyebrow flex items-center gap-3"><span aria-hidden className="h-px w-8 bg-current" />Showbiz Studios · Harare</p>
            <h1 id="hero-title" className="heading text-display">
              Brands built <em className="font-light text-sky">for the</em> <span className="text-electric">spotlight.</span>
            </h1>
            <p className="max-w-[50ch] text-lead text-muted">
              Branding, kits, lookbooks and social content for sports clubs, fashion labels and established brands across Southern Africa.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button href="/quote" size="lg">Get a quote</Button>
              <Button href={whatsappLink()} variant="secondary" size="lg"><WhatsAppIcon /> WhatsApp us</Button>
            </div>
          </div>
          <div className="relative hidden justify-self-center lg:block">
            <Stamp text="BRANDING · KITS · LOOKBOOKS · SOCIAL · " center="SBZ" size={300} rotate={-10} />
          </div>
        </div>
      </section>

      <Marquee items={["Rugby", "Hockey", "Pool", "Streetwear", "Lookbooks", "Brand refresh", "Social content", "Match day"]} />

      {/* Who we serve */}
      <Section tone="navy" aria-labelledby="serve-title">
        <SectionHeader id="serve-title" eyebrow="Who we serve" title="Three worlds. One studio." intro="Pick your door. Each one is set up around what that kind of client actually needs." />
        <IndustryDoors />
      </Section>

      {/* Services */}
      <Section tone="midnight" aria-labelledby="services-title">
        <SectionHeader
          id="services-title"
          eyebrow="What we do"
          title="Everything your brand needs to show up."
          action={<Button href="/services" variant="ghost">All services →</Button>}
        />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((s) => (
            <Card as="li" key={s.slug} title={s.name} interactive>{s.short}</Card>
          ))}
        </ul>
      </Section>

      <ProcessSteps />

      {/* Featured work (in MVP mode, only once there is real, approved work) */}
      {!(isMvp && work.length === 0) && (
        <Section tone="midnight" aria-labelledby="work-title">
          <SectionHeader id="work-title" eyebrow="Featured work" title="Recent projects." action={<Button href="/work" variant="ghost">See all work →</Button>} />
          <PortfolioGrid items={work} />
        </Section>
      )}

      <TrustSection />
      <CtaBand />
    </>
  );
}
