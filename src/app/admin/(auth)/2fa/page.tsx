import { SectionHeader } from "@/components/ui/SectionHeader";
import { AdminCodeForm } from "../AuthForms";

export default function AdminCodePage() {
  return (
    <>
      <SectionHeader level={1} eyebrow="Studio" title="One more step." intro="Enter the code from your authenticator app." />
      <AdminCodeForm />
    </>
  );
}
