import { Suspense } from "react";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { AdminSignInForm } from "../AuthForms";

async function Note({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.expired) return <p role="status" className="mb-6 text-sm font-semibold text-sky">You were signed out after 30 minutes without activity. Please sign in again.</p>;
  if (sp["signed-out"]) return <p role="status" className="mb-6 text-sm font-semibold text-sky">You&apos;re signed out.</p>;
  return null;
}

export default function AdminLoginPage(props: PageProps<"/admin/login">) {
  return (
    <>
      <SectionHeader level={1} eyebrow="Studio" title="Studio sign-in." intro="For Showbiz Studios staff only. Two-step sign-in is required." />
      <Suspense fallback={null}><Note searchParams={props.searchParams} /></Suspense>
      <AdminSignInForm />
    </>
  );
}
