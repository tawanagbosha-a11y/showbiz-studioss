import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type SectionTheme = "base" | "sports" | "fashion" | "corporate";
type Tone = "midnight" | "navy" | "abyss";

/**
 * Page section. `theme` switches personality (sports / fashion / corporate);
 * `tone` alternates the blue so neighbouring sections stay distinct.
 */
export function Section({
  theme = "base",
  tone,
  grain,
  id,
  className,
  children,
  "aria-labelledby": labelledBy,
}: {
  theme?: SectionTheme;
  tone?: Tone;
  grain?: boolean;
  id?: string;
  className?: string;
  children: ReactNode;
  "aria-labelledby"?: string;
}) {
  const toneClass = tone ? { midnight: "bg-midnight", navy: "bg-navy", abyss: "bg-abyss" }[tone] : "bg-[var(--theme-bg)]";
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      data-theme={theme === "base" ? undefined : theme}
      className={cn(theme === "base" && "theme-base", toneClass, grain && "grain", "py-section", className)}
    >
      <div className="container-site relative z-10">{children}</div>
    </section>
  );
}
