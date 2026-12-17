import { redirect } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "@/app/actions/portal";
import { Button } from "@/components/ui/Button";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { getSessionUser } from "@/lib/auth/session";

// Stage 5: signed-in landing. Stage 6 turns this into the full dashboard.
async function Portal() {
  const user = await getSessionUser();
  if (!user?.client) redirect("/portal/login");
  const c = user.client;
  return (
    <>
      <SectionHeader level={1} eyebrow="Client portal" title={`Welcome, ${c.name.split(" ")[0]}.`} />
      <dl className="grid max-w-2xl gap-4 rounded-sm border border-line bg-midnight p-6 sm:grid-cols-2">
        <div><dt className="eyebrow mb-1">Client ID</dt><dd className="font-mono text-2xl font-bold tracking-widest text-sky">{c.clientId}</dd></div>
        <div><dt className="eyebrow mb-1">Email</dt><dd className="text-ice">{c.email}</dd></div>
      </dl>
      <p className="mt-8 max-w-[56ch] text-muted">
        Your project dashboard, files, messages and invoices will appear here. We&apos;re putting the finishing touches on it.
      </p>
      <form action={signOut} className="mt-8"><Button type="submit" variant="secondary">Sign out</Button></form>
    </>
  );
}

export default function PortalPage() {
  return (
    <Section tone="navy" grain>
      <Suspense fallback={<p className="text-muted">Loading…</p>}><Portal /></Suspense>
    </Section>
  );
}
