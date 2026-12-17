import Link from "next/link";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ForgotPasswordForm } from "../AuthForms";

export default function ForgotPage() {
  return (
    <Section grain>
      <div className="max-w-xl">
        <SectionHeader level={1} eyebrow="Client portal" title="Forgot your password?" intro="No problem. We'll email you a link to choose a new one." />
        <ForgotPasswordForm />
        <p className="mt-8 text-sm text-muted">In a hurry? <Link href="/portal/login" className="text-sky underline">Sign in with an email link</Link> instead.</p>
      </div>
    </Section>
  );
}
