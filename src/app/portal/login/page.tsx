import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { RequestLinkForm } from "../LinkForms";

export default function LoginPage() {
  return (
    <Section grain>
      <div className="max-w-xl">
        <SectionHeader level={1} eyebrow="Client portal" title="Sign in." intro="Follow your project, approve designs and download your files." />
        <RequestLinkForm />
      </div>
    </Section>
  );
}
