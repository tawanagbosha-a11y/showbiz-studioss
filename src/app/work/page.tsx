import type { Metadata } from "next";
import { Section } from "@/components/ui/Section";
import { CtaBand } from "@/components/site/CtaBand";
import { PageHero } from "@/components/site/PageHero";
import { PortfolioGrid } from "@/components/site/PortfolioGrid";
import { getPortfolio } from "@/lib/data/public";

export const metadata: Metadata = {
  title: "Work",
  description: "Selected branding, sports and fashion projects by Showbiz Studios.",
  alternates: { canonical: "/work" },
};

export default async function WorkPage() {
  const items = await getPortfolio();
  return (
    <>
      <PageHero
        eyebrow="Work"
        title="Selected projects."
        intro="We only show work our clients have approved for publication. New projects are added as they're delivered."
      />
      <Section tone="navy" aria-label="Projects">
        <PortfolioGrid items={items} placeholders={6} />
      </Section>
      <CtaBand title="Want your project here next?" />
    </>
  );
}
