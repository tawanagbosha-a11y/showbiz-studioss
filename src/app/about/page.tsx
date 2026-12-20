import type { Metadata } from "next";
import { GrainImage } from "@/components/ui/GrainImage";
import { isMvp } from "@/config/mode";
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
        title="Started at home. Built for the spotlight."
        intro="Showbiz Studios, also known as Showbiz Creative Agency, designs brands for sports clubs, fashion labels and established companies. We're based in Belvedere, Harare, and work with clients across Southern Africa."
        stamp={{ text: "SHOWBIZ STUDIOS · BELVEDERE · HARARE · ", center: "SBZ" }}
      />

      <Section tone="navy" aria-labelledby="story-title">
        <div className={isMvp ? "grid gap-10" : "grid gap-10 md:grid-cols-[1fr_1.2fr]"}>
          {!isMvp && <GrainImage alt="" ratio="4/5" placeholderLabel="Founder / studio photo" />}
          <div>
            <SectionHeader id="story-title" eyebrow="Our story · Est. 2023" title="Why I started." />
            <div className="flex max-w-[56ch] flex-col gap-5 text-lead text-mist">
              <p>
                Showbiz Studios started in <strong className="text-ice">2023</strong>, in my family home, out of pure passion for design.
              </p>
              <p className="text-muted">
                No big office and no shortcuts. Just the belief that clubs, labels and businesses here deserve branding that
                looks as good as anything in the world, and the work ethic to deliver it.
              </p>
              <p className="font-display text-h3 italic text-sky">I&apos;m built for this.</p>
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
