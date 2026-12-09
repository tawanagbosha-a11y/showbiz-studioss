import type { Metadata } from "next";
import { IndustryPageView } from "@/components/site/IndustryPageView";
import { industryPages } from "@/content/site-content";

export const metadata: Metadata = {
  title: "Sports club branding, kits & match-day graphics",
  description: "Crests, kits, match-day graphics and sponsor decks for rugby, hockey, pool and other clubs in Zimbabwe and Southern Africa.",
  alternates: { canonical: "/sports" },
};

export default function Page() {
  return <IndustryPageView page={industryPages.sports} />;
}
