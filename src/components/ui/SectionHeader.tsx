import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Eyebrow (electric) → title (sky H2, or ice H1) → intro (muted). Follows the heading ladder. */
export function SectionHeader({
  eyebrow,
  title,
  intro,
  level = 2,
  align = "left",
  id,
  action,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  intro?: ReactNode;
  level?: 1 | 2;
  align?: "left" | "center";
  id?: string;
  action?: ReactNode;
  className?: string;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <header
      className={cn(
        "mb-10 flex flex-col gap-4 sm:mb-14",
        align === "center" ? "items-center text-center" : "items-start",
        className,
      )}
    >
      {eyebrow && (
        <p className="eyebrow flex items-center gap-3">
          <span aria-hidden className="h-px w-8 bg-current" />
          {eyebrow}
        </p>
      )}
      <Heading id={id} className={cn("heading max-w-[18ch]", level === 1 ? "text-h1" : "text-h2")}>
        {title}
      </Heading>
      {intro && <p className="max-w-[60ch] text-lead text-muted">{intro}</p>}
      {action}
    </header>
  );
}
