import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/config/site";
import { isMvp } from "@/config/mode";
import { LegalPage } from "@/components/site/LegalPage";
import { getBusiness } from "@/lib/settings/business";

export const metadata: Metadata = { title: "Privacy policy", description: "What personal information Showbiz Studios collects, why, who it is shared with, and your rights.", alternates: { canonical: "/privacy" } };

export default async function PrivacyPage() {
  const b = await getBusiness();
  return (
    <LegalPage title="Privacy policy" updated="17 December 2026">
      <p>
        {site.name} ({site.altName}), {b.suburb}, {b.city}, {b.country}, is responsible for the personal information described here. This policy follows Zimbabwe&apos;s Cyber and Data Protection Act, South Africa&apos;s POPIA, and the principles of the EU GDPR.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Enquiry and quote details:</strong> name, company, email, phone/WhatsApp, country, city, social handles, and what your project is about.</li>
        <li><strong>Client portal:</strong> your account email, a securely hashed password (never readable by us), two-step sign-in settings, the files and messages you share, approvals and revision notes.</li>
        <li><strong>Billing:</strong> quotes, invoices, payments, receipts, and proof-of-payment files you upload. For EcoCash/OneMoney we keep the phone number used to pay. <strong>We never receive or store card numbers</strong>: cards are entered on Paynow&apos;s page.</li>
        <li><strong>Security records:</strong> sign-in times, the browser used, and for studio staff the IP address. To stop abuse of our forms we count attempts per connection using a one-way scrambled (hashed) form of the IP address, deleted after a day.</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To reply to your enquiry and prepare your quote (you asked us to).</li>
        <li>To run your project, invoice you and send receipts (our agreement with you).</li>
        <li>To keep accounting and tax records (the law requires it).</li>
        <li>To keep the site and your account secure (our legitimate interest).</li>
      </ul>
      <p>We record when you agreed to this policy on our forms. We don&apos;t send marketing emails unless you ask for them.</p>

      <h2>Who we share it with</h2>
      <p>Only the service providers we need, and only what they need:</p>
      <ul>
        <li><strong>Paynow</strong> (Zimbabwe): to take online payments.</li>
        <li><strong>Resend</strong> (USA): to deliver our emails.</li>
        <li><strong>Our hosting provider</strong>: stores the site, database and files.{!isMvp && <> <span className="text-warning">[HOSTING PROVIDER AND COUNTRY: to be confirmed]</span></>}</li>
        <li><strong>WhatsApp</strong> (Meta): only when you choose to chat with us there.</li>
      </ul>
      <p>Some of these are outside Zimbabwe or South Africa. We only use providers that protect data to a recognised standard. We do not sell your data, and we never show your work publicly without your written approval.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Enquiries that don&apos;t become projects: {isMvp ? <>only as long as needed to answer you, then deleted (ask us any time to delete it sooner)</> : <span className="text-warning">[RETENTION PERIOD: to be confirmed]</span>}.</li>
        <li>Client, project and billing records: as long as tax and accounting law requires.</li>
        <li>Security counters: one day. Sign-in sessions: until you sign out or they expire.</li>
      </ul>

      <h2>How we protect it</h2>
      <p>Encrypted connections (HTTPS), hashed passwords, optional two-step sign-in for clients (required for studio staff), private file storage where every download checks who is asking, virus checks on uploads, and regular backups.</p>

      <h2>Your rights</h2>
      <p>
        You can ask to see the information we hold about you, correct it, delete it (where the law lets us), object to how we use it, or withdraw consent. Contact us on WhatsApp {b.phone} or email {b.email}. We reply within one working day and act within 30 days.
      </p>
      <p>
        You may also complain to the data protection authority: in Zimbabwe, POTRAZ (Postal and Telecommunications Regulatory Authority of Zimbabwe); in South Africa, the Information Regulator.
      </p>

      <h2>Children</h2>
      <p>Our services are for businesses and adults. We don&apos;t knowingly collect information from anyone under 18.</p>

      <h2>Cookies</h2>
      <p>We use only the cookies needed to sign you in. No advertising or tracking cookies. Details in our <Link href="/cookies" className="underline">cookie policy</Link>.</p>

      <h2>Changes</h2>
      <p>If we change this policy we update the date above, and tell clients by email when the change matters.</p>
    </LegalPage>
  );
}
