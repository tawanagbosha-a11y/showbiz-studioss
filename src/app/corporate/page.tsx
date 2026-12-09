import type { Metadata } from "next";
import { IndustryPageView } from "@/components/site/IndustryPageView";
import { industryPages } from "@/content/site-content";

export const metadata: Metadata = {
  title: "Social media & brand refresh for established brands",
  description: "Social media audits, content calendars, templates and brand refreshes for established companies with a weak social presence.",
  alternates: { canonical: "/corporate" },
};

export default function Page() {
  return <IndustryPageView page={industryPages.corporate} />;
}
