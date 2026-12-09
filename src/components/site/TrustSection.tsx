import Link from "next/link";
import { trustPoints } from "@/content/site-content";
import { site, whatsappLink } from "@/config/site";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";

const isPlaceholder = (v: string) => /^\[.*\]$/.test(v);

export function TrustSection() {
  return (
    <Section tone="midnight" aria-labelledby="trust-title">
      <SectionHeader id="trust-title" eyebrow="Working with us" title="Straightforward, in writing." intro="You should know exactly what you're paying for, when you'll get it, and what you own at the end." />
      <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <ul className="grid min-w-0 gap-6 sm:grid-cols-2">
          {trustPoints.map((t) => (
            <li key={t.title} className="border-l-2 border-electric pl-5">
              <h3 className="heading text-h3">{t.title}</h3>
              <p className="mt-2 text-muted">{t.body}</p>
            </li>
          ))}
        </ul>
        <aside aria-label="Business details" className="min-w-0 rounded-sm border border-line bg-navy p-6">
          <h3 className="eyebrow mb-4">Real people, real address</h3>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm [&_dd]:break-words [&_dd]:[overflow-wrap:anywhere]">
            <dt className="text-muted">Studio</dt><dd className="text-ice">{site.address.suburb}, {site.address.city}, {site.address.country}</dd>
            <dt className="text-muted">WhatsApp</dt><dd><a className="text-ice hover:text-sky" href={whatsappLink()} target="_blank" rel="noopener noreferrer">{site.phone}</a></dd>
            <dt className="text-muted">Email</dt><dd className={isPlaceholder(site.email) ? "text-warning" : "text-ice"}>{site.email}</dd>
            <dt className="text-muted">Reg. no.</dt><dd className={isPlaceholder(site.businessRegistration) ? "text-warning" : "text-ice"}>{site.businessRegistration}</dd>
          </dl>
          <p className="mt-5 text-sm text-muted">Full details in our <Link href="/terms" className="text-sky underline">terms</Link>.</p>
        </aside>
      </div>
    </Section>
  );
}
