import type { Metadata } from "next";
import { Badge } from "@/components/ui/Stamp";
import { GrainImage } from "@/components/ui/GrainImage";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CtaBand } from "@/components/site/CtaBand";
import { PageHero } from "@/components/site/PageHero";
import { TrustSection } from "@/components/site/TrustSection";

export const metadata: Metadata = {
  title: "About",
  description: "Showbiz Studios (Showbiz Creative Agency) is a branding and creative studio in Belvedere, Harare, working across Southern Africa.",
  alternates: { canonical: "/about" },
};

const values = [
  { title: "Trust over speed", body: "We'd rather do it properly than do it fast. Timelines are agreed up front and kept." },
  { title: "Honest work", body: "No made-up stats, no borrowed portfolios. What you see here is what we've made." },
  { title: "Built to last", body: "Brands that still look right in five years, not just this season." },
];

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About"
        title="A Harare studio with a long view."
        intro="Showbiz Studios, also known as Showbiz Creative Agency, designs brands for sports clubs, fashion labels and established companies. We're based in Belvedere, Harare, and work with clients across Southern Africa."
        stamp={{ text: "SHOWBIZ STUDIOS · BELVEDERE · HARARE · ", center: "SBZ" }}
      />

      <Section tone="navy" aria-labelledby="story-title">
        <div className="grid gap-10 md:grid-cols-[1fr_1.2fr]">
          <GrainImage alt="" ratio="4/5" placeholderLabel="Founder / studio photo" />
          <div>
            <SectionHeader id="story-title" eyebrow="Our story" title="Why we started." />
            <div className="flex flex-col gap-4 rounded-sm border-2 border-dashed border-warning p-6">
              <Badge tone="placeholder">Placeholder: your story</Badge>
              <p className="text-muted">
                Replace this with your own words: who founded Showbiz, when, and why. Two or three short paragraphs is plenty.
                Mention the founding year so the stamp can show it too.
              </p>
            </div>
          </div>
        </div>
      </Section>

      <Section tone="midnight" aria-labelledby="values-title">
        <SectionHeader id="values-title" eyebrow="What we stand for" title="How we work." />
        <ul className="grid gap-6 md:grid-cols-3">
          {values.map((v) => (
            <li key={v.title} className="border-l-2 border-electric pl-5">
              <h3 className="heading text-h3">{v.title}</h3>
              <p className="mt-2 text-muted">{v.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <TrustSection />
      <CtaBand />
    </>
  );
}
