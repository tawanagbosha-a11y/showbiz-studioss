import type { Metadata } from "next";

export const metadata: Metadata = { title: "Client portal", robots: { index: false, follow: false } };

export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return children;
}
