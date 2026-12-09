import { Badge } from "@/components/ui/Stamp";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CtaBand } from "./CtaBand";
import { PageHero } from "./PageHero";
import { PortfolioGrid } from "./PortfolioGrid";
import { ProcessSteps } from "./ProcessSteps";
import { services, type IndustryPage } from "@/content/site-content";
import { getPortfolio } from "@/lib/data/public";

const stamps = {
  sports: { text: "CREST · KIT · MATCH DAY · SPONSORS · ", center: "CLUB" },
  fashion: { text: "LOOKBOOK · EDITORIAL · CAMPAIGN · ", center: "SBZ" },
  corporate: { text: "AUDIT · CALENDAR · TEMPLATES · REFRESH · ", center: "SBZ" },
};

export async function IndustryPageView({ page }: { page: IndustryPage }) {
  const work = await getPortfolio(page.industry as "SPORTS" | "FASHION" | "CORPORATE");
  const related = services.filter((s) => page.serviceSlugs.includes(s.slug));
  const quoteHref = `/quote?industry=${page.industry}`;

  return (
    <>
      <PageHero
        theme={page.slug}
        eyebrow={page.eyebrow}
        title={page.title}
        intro={page.intro}
        stamp={stamps[page.slug]}
        actions={<><Button href={quoteHref} size="lg">{page.cta}</Button><Button href="/pricing" variant="secondary" size="lg">See pricing</Button></>}
      >
        <ul aria-label="Who this is for" className="mt-10 flex flex-wrap gap-2">
          {page.forWho.map((w) => <li key={w}><Badge tone="sky">{w}</Badge></li>)}
        </ul>
      </PageHero>

      <Section theme={page.slug} tone="navy" aria-labelledby="offers-title">
        <SectionHeader id="offers-title" eyebrow="What we make" title="What you get." />
        <ul className="grid gap-4 sm:grid-cols-2">
          {page.offers.map((o, i) => (
            <Card as="li" key={o.title} eyebrow={String(i + 1).padStart(2, "0")} title={o.title}>{o.body}</Card>
          ))}
        </ul>
      </Section>

      <Section theme={page.slug} tone="midnight" aria-labelledby="related-title">
        <SectionHeader id="related-title" eyebrow="Services" title="Packages for you." />
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {related.map((s) => (
            <Card as="li" key={s.slug} title={s.name} footer={<Button href={`/quote?industry=${page.industry}&service=${s.slug}`} variant="ghost" size="sm">Quote this →</Button>}>
              {s.short}
            </Card>
          ))}
        </ul>
      </Section>

      <Section theme={page.slug} tone="navy" aria-labelledby="work-title">
        <SectionHeader id="work-title" eyebrow="Work" title={`${page.eyebrow} projects.`} />
        <PortfolioGrid items={work} />
      </Section>

      <ProcessSteps tone="midnight" />
      <CtaBand cta={page.cta} href={quoteHref} />
    </>
  );
}
