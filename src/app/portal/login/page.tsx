import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { PasswordSignInForm } from "../AuthForms";
import { RequestLinkForm } from "../LinkForms";

async function SignedOutNote({ searchParams }: { searchParams: PageProps<"/portal/login">["searchParams"] }) {
  const sp = await searchParams;
  return sp["signed-out"] ? <p role="status" className="mb-8 text-sm font-semibold text-sky">You&apos;re signed out.</p> : null;
}

export default function LoginPage(props: PageProps<"/portal/login">) {
  return (
    <Section grain>
      <SectionHeader level={1} eyebrow="Client portal" title="Sign in." intro="Follow your project, approve designs, download your files and pay invoices." />
      <Suspense fallback={null}><SignedOutNote searchParams={props.searchParams} /></Suspense>
      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="link-h" className="rounded-sm border border-line bg-midnight p-6 sm:p-8">
          <h2 id="link-h" className="heading mb-5 text-h3 text-sky">Email me a link</h2>
          <RequestLinkForm />
        </section>
        <section aria-labelledby="pw-h" className="rounded-sm border border-line bg-midnight p-6 sm:p-8">
          <h2 id="pw-h" className="heading mb-5 text-h3 text-sky">Use my password</h2>
          <PasswordSignInForm />
        </section>
      </div>
    </Section>
  );
}
