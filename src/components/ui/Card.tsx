import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Props = {
  eyebrow?: string;
  title: string;
  children?: ReactNode;
  footer?: ReactNode;
  as?: "article" | "div" | "li";
  interactive?: boolean;
  className?: string;
};

/** Panel on royal blue. Corner "registration marks" nod to print heritage. */
export function Card({ eyebrow, title, children, footer, as: Tag = "article", interactive, className }: Props) {
  return (
    <Tag
      className={cn(
        "group relative flex flex-col gap-3 rounded-sm border border-line bg-royal/60 p-6 shadow-lift",
        interactive && "transition-colors duration-200 hover:border-cobalt hover:bg-royal focus-within:border-cobalt",
        className,
      )}
    >
      <span aria-hidden className="absolute left-2 top-2 h-3 w-3 border-l border-t border-sky/40" />
      <span aria-hidden className="absolute bottom-2 right-2 h-3 w-3 border-b border-r border-sky/40" />
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h3 className="heading text-h3 text-ice">{title}</h3>
      {children && <div className="text-muted">{children}</div>}
      {footer && <div className="mt-auto pt-3">{footer}</div>}
    </Tag>
  );
}
