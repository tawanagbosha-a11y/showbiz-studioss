import type { Business } from "./business";
import { site } from "./site";

// APP_URL wins; on Railway, fall back to the service's public domain so links work before you set it.
export const siteUrl = (
  process.env.APP_URL || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "http://localhost:3000")
).replace(/\/$/, "");

const isPlaceholder = (v: string) => /^\[.*\]$/.test(v);

/** schema.org Organization + LocalBusiness (ProfessionalService), from real config only. */
export function organizationJsonLd(b: Business) {
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "ProfessionalService"],
    "@id": `${siteUrl}/#organization`,
    name: site.name,
    alternateName: site.altName,
    url: siteUrl,
    logo: `${siteUrl}/brand/logo-ice-navy.png`,
    image: `${siteUrl}/brand/logo-ice-navy.png`,
    telephone: b.phone,
    ...(isPlaceholder(b.email) ? {} : { email: b.email }),
    address: {
      "@type": "PostalAddress",
      ...(isPlaceholder(b.street) ? {} : { streetAddress: b.street }),
      addressLocality: `${b.suburb}, ${b.city}`,
      addressCountry: b.countryCode,
    },
    areaServed: ["ZW", "ZA", "BW", "ZM", "NA", "MZ"].map((c) => ({ "@type": "Country", name: c })),
    contactPoint: {
      "@type": "ContactPoint",
      telephone: b.phone,
      contactType: "customer service",
      availableLanguage: ["English"],
    },
  };
}
