import { site } from "./site";

export const siteUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

const isPlaceholder = (v: string) => /^\[.*\]$/.test(v);

/** schema.org Organization + LocalBusiness (ProfessionalService), from real config only. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "ProfessionalService"],
    "@id": `${siteUrl}/#organization`,
    name: site.name,
    alternateName: site.altName,
    url: siteUrl,
    logo: `${siteUrl}/brand/logo-ice-navy.png`,
    image: `${siteUrl}/brand/logo-ice-navy.png`,
    telephone: site.phone,
    ...(isPlaceholder(site.email) ? {} : { email: site.email }),
    address: {
      "@type": "PostalAddress",
      ...(isPlaceholder(site.address.street) ? {} : { streetAddress: site.address.street }),
      addressLocality: `${site.address.suburb}, ${site.address.city}`,
      addressCountry: site.address.countryCode,
    },
    areaServed: ["ZW", "ZA", "BW", "ZM", "NA", "MZ"].map((c) => ({ "@type": "Country", name: c })),
    contactPoint: {
      "@type": "ContactPoint",
      telephone: site.phone,
      contactType: "customer service",
      availableLanguage: ["English"],
    },
  };
}
