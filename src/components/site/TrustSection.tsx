import Link from "next/link";
import { trustPoints } from "@/content/site-content";
import { isPlaceholder, waLink } from "@/config/business";
import { getBusiness } from "@/lib/settings/business";
import { getTestimonials } from "@/lib/data/public";
import { isMvp } from "@/config/mode";
import { Badge } from "@/components/ui/Stamp";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";


export async function TrustSection() {
  const [b, testimonials] = await Promise.all([getBusiness(), getTestimonials()]);
  const whatsappLink = () => waLink(b);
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
            <dt className="text-muted">Studio</dt><dd className="text-ice">{b.suburb}, {b.city}, {b.country}</dd>
            <dt className="text-muted">WhatsApp</dt><dd><a className="text-ice hover:text-sky" href={whatsappLink()} target="_blank" rel="noopener noreferrer">{b.phone}</a></dd>
            {!(isMvp && isPlaceholder(b.email)) && <><dt className="text-muted">Email</dt><dd className={isPlaceholder(b.email) ? "text-warning" : "text-ice"}>{b.email}</dd></>}
            {!(isMvp && isPlaceholder(b.businessRegistration)) && <><dt className="text-muted">Reg. no.</dt><dd className={isPlaceholder(b.businessRegistration) ? "text-warning" : "text-ice"}>{b.businessRegistration}</dd></>}
          </dl>
          <p className="mt-5 text-sm text-muted">Full details in our <Link href="/terms" className="text-sky underline">terms</Link>.</p>
        </aside>
      </div>
      {!(isMvp && testimonials.length === 0) && <div className="mt-14">
        <h3 className="eyebrow mb-5">What clients say</h3>
        {testimonials.length === 0 ? (
          <div className="flex flex-wrap items-center gap-3 rounded-sm border border-dashed border-warning/70 p-5">
            <Badge tone="placeholder">Placeholder</Badge>
            <p className="text-sm text-muted">Client reviews appear here once clients approve them for publishing. We never write our own.</p>
          </div>
        ) : (
          <ul className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((t) => (
              <li key={t.id} className="min-w-0">
                <figure className="flex h-full flex-col gap-3 rounded-sm border border-line bg-navy p-6">
                  <p className="text-sky" aria-label={`${t.rating} out of 5 stars`}>{"★".repeat(t.rating)}</p>
                  <blockquote className="flex-1 text-mist">“{t.body}”</blockquote>
                  <figcaption className="text-sm font-semibold text-ice">{t.credit}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        )}
      </div>}
    </Section>
  );
}
