import type { Metadata } from "next";

export const metadata: Metadata = { title: { default: "Studio", template: "%s · Studio" }, robots: { index: false, follow: false } };

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return <div data-admin className="border-t-4 border-electric">{children}</div>;
}
