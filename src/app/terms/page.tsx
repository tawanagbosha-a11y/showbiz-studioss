import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/config/site";
import { isPlaceholder } from "@/config/business";
import { isMvp } from "@/config/mode";
import { LegalPage } from "@/components/site/LegalPage";
import { getBusiness } from "@/lib/settings/business";
import { getPublicSetting } from "@/lib/data/public";

export const metadata: Metadata = { title: "Terms of service", description: "How quotes, deposits, revisions, payment and ownership work at Showbiz Studios.", alternates: { canonical: "/terms" } };

// Every number here (deposit %, quote validity) comes from the rates/settings config, never hard-coded.
export default async function TermsPage() {
  const b = await getBusiness();
  const [deposit, validity] = await Promise.all([
    getPublicSetting<number>("depositPercent", 50),
    getPublicSetting<number>("quoteValidityDays", 3),
  ]);
  const reg = isPlaceholder(b.businessRegistration) ? <span className="text-warning">{b.businessRegistration}</span> : b.businessRegistration;
  return (
    <LegalPage title="Terms of service" updated="17 December 2026">
      <p>
        These terms are the agreement between you (the client) and {site.name} ({site.altName}), {b.suburb}, {b.city}, {b.country}{isMvp && isPlaceholder(b.businessRegistration) ? "" : <>, registration number {reg}</>}. You accept them when you accept a quote. If anything here is unclear, WhatsApp us before you accept.
      </p>

      <h2>1. Quotes</h2>
      <ul>
        <li>Every project starts with a written quote built from our published rates. It states the services, price, currency, deposit, and the number of included revision rounds.</li>
        <li>Quotes are valid for {validity} days. After that we may re-quote.</li>
        <li>Some services show a starting price (&ldquo;From&rdquo;). For those, we confirm the final price in writing after we have seen your brief and material, before any deposit is paid.</li>
        <li>Prices in other currencies are shown for convenience. The quote states the currency you pay in.</li>
      </ul>

      <h2>2. Deposit and refunds</h2>
      <ul>
        <li>Work starts once the {deposit}% deposit on your quote is paid. It books studio time and pays for work we begin straight away.</li>
        <li><strong>Deposits are non-refundable</strong>, including if you cancel the project.</li>
        <li>The remaining {100 - deposit}% (the balance) is invoiced when the work is ready to deliver.</li>
        <li>If we cancel a project for a reason that is not yours, we refund everything you paid for work not yet delivered.</li>
      </ul>

      <h2>3. Revisions</h2>
      <ul>
        <li>Your quote states how many revision rounds are included.</li>
        <li>One revision round is one set of changes to the current design, sent together in your portal.</li>
        <li>A new direction or new brief is a new project, not a revision.</li>
        <li>Extra rounds are only done after you agree to the price in writing, and are invoiced separately.</li>
      </ul>

      <h2>4. Your part</h2>
      <ul>
        <li>Fill in the project brief and send material (logos, photos, footage, text) on time. Delays on your side move the delivery date.</li>
        <li>You confirm you have the right to use everything you send us, and that it does not break anyone else&apos;s rights.</li>
        <li>Check the final designs carefully (spelling, numbers, dates) before you approve them.</li>
      </ul>

      <h2>5. Payment</h2>
      <ul>
        <li>Pay in your client portal by EcoCash, OneMoney or card (through Paynow), or by bank transfer or cash with proof of payment.</li>
        <li>For online payments the payment provider&apos;s fee is added on top and shown before you pay. Transfers and cash have no fee from us.</li>
        <li>Every confirmed payment gets a numbered receipt.</li>
        <li>Invoices are due on the date shown. We send reminders. Work may pause while an invoice is overdue.</li>
        <li>We never see or store your card details: card payments are entered on Paynow&apos;s secure page.</li>
      </ul>

      <h2>6. Delivery</h2>
      <p>Previews are shared in your client portal. Final files are released once the balance is paid in full. Keep your own copies: we keep project files for a reasonable time but cannot guarantee to store them forever.</p>

      <h2>7. Ownership</h2>
      <ul>
        <li><strong>When the full invoice is paid, ownership of the final approved artwork transfers to you.</strong> Until then it stays ours and may not be used.</li>
        <li>Concepts and drafts you did not choose stay with us.</li>
        <li>Fonts, stock photos, music or other material from third parties stay under their own licence; we tell you when a licence needs to be bought in your name.</li>
        <li>We show completed work in our portfolio only after you approve it in writing.</li>
      </ul>

      <h2>8. Liability</h2>
      <p>We do our work with care and skill. Our total responsibility for any project is limited to the amount you paid for it. We are not responsible for losses caused by things outside our control, such as power or internet outages, or third-party services.</p>

      <h2>9. Disputes and law</h2>
      <p>If something goes wrong, tell us first. We will try to fix it quickly and fairly. These terms are governed by the laws of Zimbabwe.</p>

      <h2>10. Changes</h2>
      <p>We may update these terms. The version that applies to your project is the one in place when you accepted your quote.</p>

      <h2>Contact</h2>
      <p>WhatsApp {b.phone} or email {b.email}. We reply within one working day. See also our <Link href="/privacy" className="underline">privacy policy</Link> and <Link href="/cookies" className="underline">cookie policy</Link>.</p>
    </LegalPage>
  );
}
