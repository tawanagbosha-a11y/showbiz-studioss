import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Stamp";
import { cn } from "@/lib/cn";

export const fmtDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Harare" });
export const fmtDateTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Harare" });
export const isoDate = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
export const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;

export const INDUSTRIES = [
  { value: "SPORTS", label: "Sports" }, { value: "FASHION", label: "Fashion" }, { value: "CORPORATE", label: "Corporate" }, { value: "OTHER", label: "Other" },
];

export function Panel({ title, intro, children, action, className }: { title: string; intro?: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-sm border border-line bg-midnight p-5", className)}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="heading text-h3 text-sky">{title}</h2>
        {action}
      </div>
      {intro && <p className="mb-4 max-w-[65ch] text-sm text-muted">{intro}</p>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, href, tone = "ice" }: { label: string; value: ReactNode; sub?: ReactNode; href?: string; tone?: "ice" | "warning" | "sky" }) {
  const body = (
    <>
      <p className="eyebrow mb-2">{label}</p>
      <p className={cn("heading text-h2", tone === "warning" ? "text-warning" : tone === "sky" ? "text-sky" : "text-ice")}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </>
  );
  const cls = "block min-w-0 rounded-sm border border-line bg-midnight p-4";
  return href ? <Link href={href} className={cn(cls, "transition-colors hover:border-electric")}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** The client ID, shown everywhere a client appears, linking to their profile. */
export function ClientRef({ clientId, name }: { clientId: string; name?: string | null }) {
  return (
    <Link href={`/admin/clients/${clientId}`} className="inline-flex flex-wrap items-baseline gap-x-2 hover:underline">
      <span className="font-mono text-sm font-bold tracking-wider text-sky">{clientId}</span>
      {name && <span className="text-mist">{name}</span>}
    </Link>
  );
}

const STATUS_TONE: Record<string, "electric" | "sky" | "ice" | "placeholder"> = {
  NEW: "ice", DRAFT: "placeholder", SENT: "sky", PAID: "ice", OVERDUE: "placeholder", VOID: "placeholder",
  AWAITING_DEPOSIT: "placeholder", DEPOSIT_PAID: "sky", IN_PROGRESS: "electric", REVISIONS: "electric", DELIVERED: "sky", CANCELLED: "placeholder",
  ACTIVE: "electric", DONE: "ice", PENDING: "placeholder", ACCEPTED: "ice", DECLINED: "placeholder", EXPIRED: "placeholder",
  RUNNING: "electric", SKIPPED: "placeholder", FAILED: "placeholder", SUGGESTED: "sky", DISMISSED: "placeholder",
};
export const statusLabel = (s: string) => s.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "electric"}>{label ?? statusLabel(status)}</Badge>;
}

/** Wide tables scroll sideways inside their box on phones (relative: keeps sr-only cells inside). */
export function TableWrap({ children }: { children: ReactNode }) {
  return <div className="relative -mx-5 overflow-x-auto px-5"><table className="w-full min-w-[560px] text-left text-sm [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_th]:pb-2 [&_th]:pr-4 [&_th]:text-xs [&_th]:font-bold [&_th]:uppercase [&_th]:tracking-widest [&_th]:text-muted [&_tr]:border-b [&_tr]:border-line/60">{children}</table></div>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

export function PageTitle({ title, intro, children }: { title: string; intro?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow mb-2">Admin</p>
        <h1 className="heading text-h1 text-ice">{title}</h1>
        {intro && <p className="mt-2 max-w-[65ch] text-muted">{intro}</p>}
      </div>
      {children}
    </div>
  );
}

export const Loading = () => <p className="text-muted">Loading…</p>;
