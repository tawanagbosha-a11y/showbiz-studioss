import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { VerifyLinkForm } from "../LinkForms";

async function Verify({ searchParams }: { searchParams: PageProps<"/portal/verify">["searchParams"] }) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return <VerifyLinkForm token={token} />;
}

export default function VerifyPage(props: PageProps<"/portal/verify">) {
  return (
    <Section grain>
      <div className="max-w-xl">
        <SectionHeader level={1} eyebrow="Client portal" title="Almost there." intro="Press the button to sign in securely on this device." />
        <Suspense fallback={null}><Verify searchParams={props.searchParams} /></Suspense>
      </div>
    </Section>
  );
}
