import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "whatsapp";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 font-sans font-bold uppercase tracking-[0.08em] " +
  "rounded-xs transition-[transform,box-shadow,background-color,color] duration-200 ease-out-soft " +
  "disabled:cursor-not-allowed disabled:opacity-50 select-none text-center text-balance";

const variants: Record<Variant, string> = {
  // electric fill, midnight ink (4.8:1), printed offset shadow on hover
  primary:
    "bg-electric text-midnight hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_var(--color-ice)] active:translate-0 active:shadow-none",
  secondary:
    "border-2 border-ice text-ice hover:bg-ice hover:text-midnight",
  ghost: "text-sky underline-offset-4 hover:text-ice hover:underline",
  // still blue-on-blue: WhatsApp is recognised by its icon, not by green
  whatsapp:
    "bg-ice text-midnight hover:bg-mist hover:shadow-glow",
};

const sizes: Record<Size, string> = {
  sm: "min-h-9 px-3 text-xs",
  md: "min-h-11 px-5 text-sm", // 44px: comfortable thumb target
  lg: "min-h-14 px-7 text-base",
};

type Common = { variant?: Variant; size?: Size; className?: string; children: ReactNode };
type AsButton = Common & Omit<ComponentProps<"button">, keyof Common> & { href?: undefined };
type AsLink = Common & Omit<ComponentProps<typeof Link>, keyof Common> & { href: string };

export function Button(props: AsButton | AsLink) {
  const { variant = "primary", size = "md", className, children, ...rest } = props;
  const classes = cn(base, variants[variant], sizes[size], className);

  if (typeof props.href === "string") {
    const external = /^https?:\/\//.test(props.href);
    return (
      <Link
        className={classes}
        {...(rest as Omit<AsLink, keyof Common>)}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
      </Link>
    );
  }
  return (
    <button className={classes} {...(rest as Omit<AsButton, keyof Common>)} type={(rest as AsButton).type ?? "button"}>
      {children}
    </button>
  );
}
