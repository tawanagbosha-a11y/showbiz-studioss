import { Button, Section, SectionHeader, Stamp } from "@/components/ui";

// Temporary holding page. The real home page is built in Stage 3.
export default function Home() {
  return (
    <Section grain className="relative overflow-hidden">
      <div aria-hidden className="halftone absolute -right-20 -top-20 h-96 w-96" />
      <Stamp className="absolute right-0 top-0 hidden sm:block" />
      <SectionHeader
        level={1}
        eyebrow="Showbiz Studios"
        title="Website in progress."
        intro="We're building our new home. For now, message us on WhatsApp and we'll talk about your project."
        action={<Button href="/styleguide" variant="secondary">View the style guide</Button>}
      />
    </Section>
  );
}
