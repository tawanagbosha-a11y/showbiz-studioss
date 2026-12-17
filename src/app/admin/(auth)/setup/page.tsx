import { Suspense } from "react";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { AdminSetupForm } from "../AuthForms";

async function Setup({ searchParams }: { searchParams: PageProps<"/admin/setup">["searchParams"] }) {
  const sp = await searchParams;
  return <AdminSetupForm token={typeof sp.token === "string" ? sp.token : ""} />;
}

export default function AdminSetupPage(props: PageProps<"/admin/setup">) {
  return (
    <>
      <SectionHeader level={1} eyebrow="Studio" title="Set up your studio account." intro="Choose a password, then switch on two-step sign-in." />
      <Suspense fallback={null}><Setup searchParams={props.searchParams} /></Suspense>
    </>
  );
}
