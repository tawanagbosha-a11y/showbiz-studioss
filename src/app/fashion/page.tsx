import type { Metadata } from "next";
import { IndustryPageView } from "@/components/site/IndustryPageView";
import { industryPages } from "@/content/site-content";

export const metadata: Metadata = {
  title: "Fashion branding & lookbooks",
  description: "Label identities, editorial lookbooks, campaign assets and line sheets for fashion brands in Southern Africa.",
  alternates: { canonical: "/fashion" },
};

export default function Page() {
  return <IndustryPageView page={industryPages.fashion} />;
}
