import type { Metadata, Viewport } from "next";
import { Fraunces, Montserrat } from "next/font/google";
import { Footer, Nav, WhatsAppFloat } from "@/components/ui";
import { siteUrl } from "@/config/seo";
import { site } from "@/config/site";
import { BusinessProvider } from "@/components/BusinessProvider";
import { getBusiness } from "@/lib/settings/business";
import "./globals.css";

// Display serif (headlines). Free, SIL Open Font Licence: commercial use OK.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

// Clean geometric sans (body, UI). Same family feel as the logo. SIL OFL.
const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
  style: ["normal"], // italic is drawn by the browser (a few labels only): one less font file on mobile data
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${site.name} | ${site.altName}`, template: `%s | ${site.name}` },
  description: "Branding, sports kits, fashion lookbooks and social media for brands across Southern Africa.",
  metadataBase: new URL(siteUrl),
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_ZW",
    images: [{ url: "/brand/og-default.png", width: 1200, height: 630, alt: site.name }],
  },
  twitter: { card: "summary_large_image" },
  icons: { icon: "/brand/icon.png", apple: "/brand/icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#06122e",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const business = await getBusiness();
  return (
    <html lang="en" className={`${fraunces.variable} ${montserrat.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <BusinessProvider value={business}>
          <Nav />
          <main id="main" className="flex-1">{children}</main>
          <Footer />
          <WhatsAppFloat />
        </BusinessProvider>
      </body>
    </html>
  );
}
