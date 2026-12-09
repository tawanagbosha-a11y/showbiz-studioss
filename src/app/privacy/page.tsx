import type { Metadata } from "next";
import { LegalPage } from "@/components/site/LegalPage";
import { site } from "@/config/site";

export const metadata: Metadata = { title: "Privacy policy", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="9 December 2026">
      <p>{site.name} respects your privacy. This policy explains what we collect, why, and your rights. It is written to meet Zimbabwe&apos;s Cyber and Data Protection Act, South Africa&apos;s POPIA, and the principles of the EU GDPR.</p>
      <h2>What we collect</h2>
      <ul>
        <li>Details you give us: name, company, email, phone/WhatsApp, country, and what your project is about.</li>
        <li>Project files and messages you share in your client portal.</li>
        <li>Billing records for quotes, invoices and payments. We never store card numbers.</li>
      </ul>
      <h2>Why we use it</h2>
      <p>To reply to your enquiry, prepare quotes, deliver your project, invoice you, and keep records the law requires. We record the date you gave consent on our forms.</p>
      <h2>Who we share it with</h2>
      <p>Only service providers we need to run the business (for example hosting, email and payment providers), and only what they need. We do not sell your data.</p>
      <h2>How long we keep it</h2>
      <p>Enquiries that don&apos;t become projects: [RETENTION PERIOD: to be confirmed]. Client and billing records: as long as tax law requires.</p>
      <h2>Your rights</h2>
      <p>You can ask to see, correct or delete your personal information, or withdraw consent, at any time. Contact us on WhatsApp {site.phone} or by email at {site.email}.</p>
      <h2>Cookies</h2>
      <p>This site uses only the cookies needed to keep you signed in to your portal. No advertising trackers.</p>
    </LegalPage>
  );
}
