import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { SecondFactorForm } from "../AuthForms";

export default function TwoFactorPage() {
  return (
    <Section grain>
      <div className="max-w-xl">
        <SectionHeader level={1} eyebrow="Client portal" title="One more step." intro="Open your authenticator app and enter the 6-digit code for Showbiz Studios." />
        <SecondFactorForm />
      </div>
    </Section>
  );
}
