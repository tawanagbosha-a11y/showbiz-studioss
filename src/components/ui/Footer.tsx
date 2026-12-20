import { cacheLife } from "next/cache";
import Link from "next/link";
import { legalNav, mainNav } from "@/config/navigation";
import { site } from "@/config/site";
import { isPlaceholder, waLink } from "@/config/business";
import { isMvp } from "@/config/mode";
import { getBusiness } from "@/lib/settings/business";
import { Logo } from "./Logo";
import { Stamp } from "./Stamp";


async function getCurrentYear() {
  "use cache";
  cacheLife("days"); // rolls over to the new year within a day
  return new Date().getFullYear();
}

/** Footer on the deepest blue. Real contact details, placeholders flagged in amber. */
export async function Footer() {
  const [year, b] = await Promise.all([getCurrentYear(), getBusiness()]);
  const addressLine = [b.street, b.suburb, b.city, b.country].filter((p) => !isPlaceholder(p)).join(", ");
  const whatsappLink = () => waLink(b);

  return (
    <footer className="grain border-t-2 border-electric bg-abyss pb-24 pt-16 sm:pb-16">
      <div className="container-site relative z-10 grid gap-12 md:grid-cols-[1.2fr_1fr_1fr]">
        <div className="flex flex-col gap-6">
          <Logo height={72} />
          <p className="max-w-[34ch] text-sm text-muted">
            Branding, kits, lookbooks and social content for sports clubs, fashion labels and established brands.
          </p>
          <Stamp size={96} className="text-cobalt" />
        </div>

        <div>
          <h2 className="eyebrow mb-4">Contact</h2>
          <address className="flex flex-col gap-2 text-sm not-italic">
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer" className="text-ice hover:text-sky">
              WhatsApp {b.phone}
            </a>
            <a href={`tel:${b.phone}`} className="text-ice hover:text-sky">Call {b.phone}</a>
            {isPlaceholder(b.email) ? (
              <span className="text-warning">Email {b.email}</span>
            ) : (
              <a href={`mailto:${b.email}`} className="text-ice hover:text-sky">{b.email}</a>
            )}
            <span className="text-muted">{addressLine}</span>
          </address>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <h2 className="eyebrow mb-4">Studio</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {mainNav.map((l) => (
                <li key={l.href}><Link href={l.href} className="text-muted hover:text-ice">{l.label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="eyebrow mb-4">Legal</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {legalNav.map((l) => (
                <li key={l.href}><Link href={l.href} className="text-muted hover:text-ice">{l.label}</Link></li>
              ))}
              <li><Link href="/portal" className="text-muted hover:text-ice">Client login</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="container-site relative z-10 mt-12 flex flex-col gap-2 border-t border-line pt-6 text-xs text-muted sm:flex-row sm:justify-between">
        <p>© {year} {site.name} ({site.altName}). All rights reserved.</p>
        {!(isMvp && isPlaceholder(b.businessRegistration)) && (
          <p className={isPlaceholder(b.businessRegistration) ? "text-warning [overflow-wrap:anywhere]" : undefined}>
            Reg. no. {b.businessRegistration}
          </p>
        )}
      </div>
    </footer>
  );
}
