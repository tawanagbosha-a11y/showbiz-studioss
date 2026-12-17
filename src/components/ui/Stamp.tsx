import { useId } from "react";
import { cn } from "@/lib/cn";

/** Circular badge/stamp with text running round the edge. Pure SVG, scales crisply. */
export function Stamp({
  text = "SHOWBIZ STUDIOS · HARARE · EST. 2023 · ",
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
      viewBox="0 0 240 240"
      width={size}
      height={size}
      role="img"
      aria-label={`${center}: ${text.replace(/·/g, "").trim()}`}
      className={cn("text-electric", className)}
      style={{ transform: `rotate(${rotate}deg)` }}
    >
      {/* Drawn at 2x so the ring text is a legible size for audits; it scales with `size` anyway */}
      <defs>
        <path id={id} d="M120,120 m-88,0 a88,88 0 1,1 176,0 a88,88 0 1,1 -176,0" />
      </defs>
      <circle cx="120" cy="120" r="114" fill="none" stroke="currentColor" strokeWidth="5" />
      <circle cx="120" cy="120" r="66" fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="4 6" />
      <text fill="currentColor" fontSize="19" fontWeight="800" letterSpacing="3.2" fontFamily="var(--font-sans)">
        <textPath href={`#${id}`}>{text}</textPath>
      </text>
      <text x="120" y="132" textAnchor="middle" fill="currentColor" fontSize="36" fontWeight="900" fontStyle="italic" fontFamily="var(--font-sans)">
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
