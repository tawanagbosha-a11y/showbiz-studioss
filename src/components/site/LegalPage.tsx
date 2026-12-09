import type { ReactNode } from "react";
import { Section } from "@/components/ui/Section";
import { PageHero } from "./PageHero";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <>
      <PageHero eyebrow="Legal" title={title} intro={`Last updated ${updated}.`} />
      <div role="note" className="border-y-2 border-dashed border-warning bg-abyss py-4">
        <p className="container-site text-sm font-semibold text-warning">
          DRAFT: this page will be reviewed and finalised before launch (Stage 10). It is not yet legal advice or a final agreement.
        </p>
      </div>
      <Section tone="navy" aria-label={title}>
        <div className="max-w-[68ch] space-y-6 text-mist [&_h2]:heading [&_h2]:pt-6 [&_h2]:text-h3 [&_h2]:text-sky [&_li]:ml-5 [&_li]:list-disc [&_li]:pl-1 [&_ul]:space-y-2">
          {children}
        </div>
      </Section>
    </>
  );
}
