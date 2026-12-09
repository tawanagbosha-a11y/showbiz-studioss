import { useId } from "react";
import { cn } from "@/lib/cn";

/** Circular badge/stamp with text running round the edge. Pure SVG, scales crisply. */
export function Stamp({
  text = "SHOWBIZ STUDIOS · HARARE · EST. [YEAR] · ",
  center = "SBZ",
  size = 128,
  rotate = -12,
  className,
}: {
  text?: string;
  center?: string;
  size?: number;
  rotate?: number;
  className?: string;
}) {
  const id = useId();
  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role="img"
      aria-label={`${center}: ${text.replace(/·/g, "").trim()}`}
      className={cn("text-electric", className)}
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      <defs>
        <path id={id} d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
      </defs>
      <circle cx="60" cy="60" r="57" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="60" cy="60" r="33" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 3" />
      <text fill="currentColor" fontSize="9.5" fontWeight="800" letterSpacing="1.6" fontFamily="var(--font-sans)">
        <textPath href={`#${id}`}>{text}</textPath>
      </text>
      <text x="60" y="66" textAnchor="middle" fill="currentColor" fontSize="18" fontWeight="900" fontStyle="italic" fontFamily="var(--font-sans)">
        {center}
      </text>
    </svg>
  );
}

/** Small pill badge: labels, tags, statuses. */
export function Badge({
  children,
  tone = "electric",
  className,
}: {
  children: React.ReactNode;
  tone?: "electric" | "sky" | "ice" | "placeholder";
  className?: string;
}) {
  const tones = {
    electric: "border-electric text-electric",
    sky: "border-sky text-sky",
    ice: "border-ice bg-ice text-midnight",
    placeholder: "border-warning border-dashed text-warning",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-stamp border-2 px-3 py-1 text-[0.6875rem] font-extrabold uppercase tracking-[0.14em]",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
