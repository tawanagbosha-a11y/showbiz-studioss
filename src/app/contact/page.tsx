import type { Metadata } from "next";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { WhatsAppIcon } from "@/components/ui/WhatsAppButton";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { PageHero } from "@/components/site/PageHero";
import { isPlaceholder, waLink } from "@/config/business";
import { getBusiness } from "@/lib/settings/business";

export const metadata: Metadata = {
  title: "Contact",
  description: "WhatsApp, call or message Showbiz Studios in Belvedere, Harare, Zimbabwe.",
  alternates: { canonical: "/contact" },
};


export default async function ContactPage() {
  const b = await getBusiness();
  const whatsappLink = () => waLink(b);
  return (
    <>
      <PageHero eyebrow="Contact" title="Let's talk." intro="WhatsApp is quickest. Prefer writing it down? Use the form and we'll reply within one working day." />
      <Section tone="navy" aria-label="Contact options">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
          <aside className="flex flex-col gap-8">
            <div>
              <h2 className="eyebrow mb-3">WhatsApp</h2>
              <Button href={whatsappLink()} variant="whatsapp" size="lg"><WhatsAppIcon /> {b.phone}</Button>
            </div>
            <div>
              <h2 className="eyebrow mb-3">Call</h2>
              <a href={`tel:${b.phone}`} className="font-display text-h3 text-ice hover:text-sky">{b.phone}</a>
            </div>
            <div>
              <h2 className="eyebrow mb-3">Email</h2>
              {isPlaceholder(b.email)
                ? <p className="text-warning">{b.email}</p>
                : <a href={`mailto:${b.email}`} className="text-ice hover:text-sky">{b.email}</a>}
            </div>
            <div>
              <h2 className="eyebrow mb-3">Studio</h2>
              <address className="not-italic text-mist">
                {!isPlaceholder(b.street) && <>{b.street}<br /></>}
                {b.suburb}<br />{b.city}, {b.country}
              </address>
              <p className="mt-2 text-sm text-muted">Visits by appointment.</p>
            </div>
          </aside>
          <div>
            <h2 className="heading mb-8 text-h2">Send us a message</h2>
            <EnquiryForm variant="contact" />
          </div>
        </div>
      </Section>
    </>
  );
}
