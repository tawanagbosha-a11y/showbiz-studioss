"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const links = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/pipeline", label: "Pipeline" },
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/clients", label: "Clients" },
  { href: "/admin/projects", label: "Projects" },
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/reports", label: "Reports" },
  { href: "/admin/automation", label: "Automation" },
  { href: "/admin/portfolio", label: "Portfolio" },
  { href: "/admin/testimonials", label: "Testimonials" },
  { href: "/admin/rates", label: "Rates" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/audit", label: "Audit log" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Studio" className="container-site flex flex-wrap gap-2 pb-3">
      {links.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
            className={cn("rounded-stamp border px-3 py-1.5 text-xs font-bold uppercase tracking-widest",
              active ? "border-electric bg-electric text-midnight" : "border-line text-muted hover:border-electric hover:text-ice")}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
