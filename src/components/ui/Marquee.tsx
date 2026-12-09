import { cn } from "@/lib/cn";

/**
 * Scrolling strip of words (services, sports, cities...). CSS-only.
 * Pauses on hover; stops completely under prefers-reduced-motion.
 * Content is duplicated for a seamless loop; the copy is hidden from screen readers.
 */
export function Marquee({
  items,
  separator = "✦",
  speed = 30,
  className,
}: {
  items: string[];
  separator?: string;
  speed?: number;
  className?: string;
}) {
  const row = (hidden?: boolean) => (
    <ul aria-hidden={hidden || undefined} className="flex shrink-0 items-center">
      {items.map((item, i) => (
        <li key={i} className="flex items-center whitespace-nowrap">
          <span className="px-6">{item}</span>
          <span aria-hidden className="text-electric">{separator}</span>
        </li>
      ))}
    </ul>
  );
  return (
    <div
      className={cn(
        "overflow-hidden border-y-2 border-electric bg-midnight py-4 font-sans text-xl font-black uppercase italic tracking-tight text-ice sm:text-2xl",
        className,
      )}
    >
      <div className="flex w-max animate-marquee hover:[animation-play-state:paused]" style={{ ["--marquee-duration" as string]: `${speed}s` }}>
        {row()}
        {row(true)}
      </div>
    </div>
  );
}
