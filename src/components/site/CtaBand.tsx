import { Button } from "@/components/ui/Button";
import { WhatsAppIcon } from "@/components/ui/WhatsAppButton";
import { waLink } from "@/config/business";
import { getBusiness } from "@/lib/settings/business";

export async function CtaBand({
  title = "Got a project in mind?",
  body = "Tell us what you need and get a clear, written quote.",
  cta = "Get a quote",
  href = "/quote",
}: { title?: string; body?: string; cta?: string; href?: string }) {
  const b = await getBusiness();
  const whatsappLink = () => waLink(b);
  return (
    <section aria-labelledby="cta-title" className="grain relative overflow-hidden border-y-2 border-electric bg-royal py-16 sm:py-20">
      <div aria-hidden className="halftone absolute inset-y-0 right-0 w-2/3" />
      <div className="container-site relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 id="cta-title" className="heading text-h2 text-ice">{title}</h2>
          <p className="mt-3 max-w-[48ch] text-lead text-muted">{body}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button href={href} size="lg">{cta}</Button>
          <Button href={whatsappLink()} variant="whatsapp" size="lg"><WhatsAppIcon /> WhatsApp</Button>
        </div>
      </div>
    </section>
  );
}
