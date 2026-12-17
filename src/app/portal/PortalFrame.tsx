import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions/portal";
import { Section } from "@/components/ui/Section";
import { cn } from "@/lib/cn";

const TABS = [
  { href: "/portal", label: "Dashboard", key: "dashboard" },
  { href: "/portal/new", label: "New project", key: "new" },
  { href: "/portal/billing", label: "Quotes & invoices", key: "billing" },
  { href: "/portal/security", label: "Security", key: "security" },
] as const;

export type PortalTab = (typeof TABS)[number]["key"] | "project";

/** Signed-in portal chrome: client ID, tabs, sign out. */
export function PortalFrame({ clientId, active, children }: { clientId: string; active: PortalTab; children: ReactNode }) {
  return (
    <>
      <div className="border-b border-line bg-abyss">
        <div className="container-site flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <span className="font-mono text-sm font-bold tracking-widest text-sky">{clientId}</span>
          <nav aria-label="Client portal" className="order-last -mx-1 flex w-full flex-wrap gap-1 md:order-none md:w-auto md:flex-1">
            {TABS.map((t) => (
              <Link key={t.key} href={t.href} aria-current={active === t.key ? "page" : undefined}
                className={cn("shrink-0 rounded-stamp px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] transition-colors",
                  active === t.key ? "bg-electric text-midnight" : "text-muted hover:text-ice")}>
                {t.label}
              </Link>
            ))}
          </nav>
          <form action={signOut}><button type="submit" className="text-xs font-bold uppercase tracking-[0.12em] text-muted hover:text-ice">Sign out</button></form>
        </div>
      </div>
      <Section tone="navy" grain>{children}</Section>
    </>
  );
}
