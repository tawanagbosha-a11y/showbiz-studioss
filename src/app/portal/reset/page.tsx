import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { ResetPasswordForm } from "../AuthForms";

async function Reset({ searchParams }: { searchParams: PageProps<"/portal/reset">["searchParams"] }) {
  const sp = await searchParams;
  return <ResetPasswordForm token={typeof sp.token === "string" ? sp.token : ""} />;
}

// The link is only used when the form is submitted, so email scanners opening it don't use it up.
export default function ResetPage(props: PageProps<"/portal/reset">) {
  return (
    <Section grain>
      <div className="max-w-xl">
        <SectionHeader level={1} eyebrow="Client portal" title="Choose a new password." intro="You'll be signed out on every other device." />
        <Suspense fallback={null}><Reset searchParams={props.searchParams} /></Suspense>
      </div>
    </Section>
  );
}
