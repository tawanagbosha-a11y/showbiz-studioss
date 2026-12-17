import { Suspense } from "react";
import { Section } from "@/components/ui/Section";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { getServiceOptions } from "@/lib/pricing/config";
import { requireClient } from "@/lib/portal/auth";
import { PortalFrame } from "../PortalFrame";
import { NewProjectForm } from "../ProjectForms";

async function NewProject() {
  const [{ client }, services] = await Promise.all([requireClient(), getServiceOptions()]);
  return (
    <PortalFrame clientId={client.clientId} active="new">
      <div className="max-w-2xl">
        <SectionHeader level={1} eyebrow="Client portal" title="Start a new project."
          intro="We already have your details, so just tell us what you need. We reply with a quote within one working day." />
        <NewProjectForm services={services.map((s) => ({ slug: s.slug, name: s.name }))} />
      </div>
    </PortalFrame>
  );
}

export default function NewProjectPage() {
  return <Suspense fallback={<Section tone="navy"><p className="text-muted">Loading…</p></Section>}><NewProject /></Suspense>;
}
