import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";

const variants = {
  default: "/brand/logo-ice-knockout.webp",       // letters show the blue behind them
  electric: "/brand/logo-electric-knockout.webp",
  solid: "/brand/logo-ice-navy.webp",              // solid letters: safe on any background
} as const;

export function Logo({
  variant = "default",
  height = 44,
  href = "/",
  className,
  priority,
}: {
  variant?: keyof typeof variants;
  height?: number;
  href?: string | null;
  className?: string;
  priority?: boolean;
}) {
  const width = Math.round((height * 1148) / 998);
  const img = (
    <Image
      src={variants[variant]}
      alt="Showbiz Studios, Showbiz Creative Agency"
      width={width}
      height={height}
      priority={priority}
      className={cn("h-auto", className)}
      style={{ width, height }}
    />
  );
  return href ? (
    <Link href={href} aria-label="Showbiz Studios home" className="inline-block shrink-0">
      {img}
    </Link>
  ) : (
    img
  );
}
