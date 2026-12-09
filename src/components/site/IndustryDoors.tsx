import Link from "next/link";
import { Stamp } from "@/components/ui/Stamp";

const doors = [
  { href: "/sports", theme: "sports", eyebrow: "01 · Sports", title: "Clubs & leagues", body: "Crests, kits, match-day graphics, sponsor decks.", stamp: ["MATCH DAY · KITS · CRESTS · ", "CLUB"] },
  { href: "/fashion", theme: "fashion", eyebrow: "02 · Fashion", title: "Labels & designers", body: "Identities, lookbooks, campaigns, line sheets.", stamp: ["LOOKBOOK · CAMPAIGN · LABEL · ", "SS"] },
  { href: "/corporate", theme: "corporate", eyebrow: "03 · Corporate", title: "Established brands", body: "Social audits, content calendars, brand refresh.", stamp: ["AUDIT · CALENDAR · REFRESH · ", "CO"] },
] as const;

/** Three big doorways into the industry pages, each in its own theme. */
export function IndustryDoors() {
  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {doors.map((d) => (
        <li key={d.href} data-theme={d.theme} className="group relative overflow-hidden rounded-sm border border-line bg-[var(--theme-bg)] transition-colors hover:border-electric focus-within:border-electric">
          <Link href={d.href} className="flex min-h-72 flex-col gap-3 p-7 focus-visible:outline-none">
            <span className="eyebrow">{d.eyebrow}</span>
            <h3 className="heading text-h2 text-ice">{d.title}</h3>
            <p className="max-w-[30ch] text-muted">{d.body}</p>
            <span className="mt-auto text-sm font-bold uppercase tracking-[0.12em] text-sky group-hover:text-ice">
              Explore <span aria-hidden className="inline-block transition-transform group-hover:translate-x-1">→</span>
            </span>
            <span aria-hidden className="absolute inset-0 rounded-sm group-focus-visible:outline-3 group-focus-visible:outline-sky" />
          </Link>
          <Stamp text={d.stamp[0]} center={d.stamp[1]} size={110} className="pointer-events-none absolute -bottom-6 -right-6 text-cobalt opacity-70" />
        </li>
      ))}
    </ul>
  );
}
