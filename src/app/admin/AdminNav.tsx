import Link from "next/link";

const links = [
  { href: "/admin/leads", label: "Leads" },
  { href: "/admin/clients", label: "Clients" },
  { href: "/admin/rates", label: "Rates" },
];

export function AdminNav() {
  return (
    <nav aria-label="Admin" className="container-site flex flex-wrap gap-2 pb-2">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="rounded-stamp border border-line px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-muted hover:border-electric hover:text-ice">
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
