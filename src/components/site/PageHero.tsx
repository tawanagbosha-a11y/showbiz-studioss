import type { ReactNode } from "react";
import { Section, type SectionTheme } from "@/components/ui/Section";
import { Stamp } from "@/components/ui/Stamp";

/** Top-of-page hero for inner pages: H1 in ice, intro, optional actions. */
export function PageHero({
  eyebrow, title, intro, actions, theme = "base", stamp, children,
}: {
  eyebrow: string;
  title: ReactNode;
  intro?: ReactNode;
  actions?: ReactNode;
  theme?: SectionTheme;
  stamp?: { text: string; center: string };
  children?: ReactNode;
}) {
  return (
    <Section theme={theme} grain className="relative overflow-hidden !pb-16 sm:!pb-20">
      <div aria-hidden className="halftone absolute -right-16 -top-10 h-[28rem] w-[28rem]" />
      <div className="grid items-center gap-10 md:grid-cols-[1fr_auto]">
        <div className="flex flex-col gap-5">
          <p className="eyebrow flex items-center gap-3"><span aria-hidden className="h-px w-8 bg-current" />{eyebrow}</p>
          <h1 className="heading max-w-[16ch] text-h1">{title}</h1>
          {intro && <p className="max-w-[58ch] text-lead text-muted">{intro}</p>}
          {actions && <div className="mt-2 flex flex-wrap gap-3">{actions}</div>}
        </div>
        {stamp && <Stamp text={stamp.text} center={stamp.center} size={190} className="hidden md:block" />}
      </div>
      {children}
    </Section>
  );
}
