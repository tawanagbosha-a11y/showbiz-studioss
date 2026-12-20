import { Badge } from "@/components/ui/Stamp";
import { GrainImage } from "@/components/ui/GrainImage";
import { isMvp } from "@/config/mode";
import type { PublicPortfolioItem } from "@/lib/data/public";

const industryLabel: Record<string, string> = { SPORTS: "Sports", FASHION: "Fashion", CORPORATE: "Corporate", OTHER: "Other" };

/**
 * Real, client-approved work from the database. While there's none, shows clearly
 * marked placeholder slots (never invented clients).
 */
export function PortfolioGrid({ items, placeholders = 3 }: { items: PublicPortfolioItem[]; placeholders?: number }) {
  if (items.length === 0 && isMvp) {
    return (
      <p className="max-w-[56ch] text-lead text-muted">
        We&apos;re adding finished projects here as clients approve them. Want to see work like yours? WhatsApp us and we&apos;ll send examples.
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: placeholders }, (_, i) => (
            <li key={i} className="flex flex-col gap-3">
              <GrainImage alt="" ratio="4/3" placeholderLabel="Project coming soon" />
              <p className="text-sm text-muted">Portfolio slot. Real projects appear here once the client approves.</p>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((p) => (
        <li key={p.slug}>
          <article className="flex flex-col gap-3">
            <GrainImage src={p.coverImageKey ?? undefined} alt={p.coverAlt ?? p.title} ratio="4/3" unoptimized={p.coverImageKey?.startsWith("/media/")} />
            <div className="flex items-center gap-2"><Badge tone="sky">{industryLabel[p.industry]}</Badge></div>
            <h3 className="heading text-h3 text-ice">{p.title}</h3>
            <p className="text-sm text-muted"><span className="text-mist">{p.clientName}</span> · {p.summary}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}
