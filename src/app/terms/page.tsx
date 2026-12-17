import type { Metadata } from "next";
import { site } from "@/config/site";
import { LegalPage } from "@/components/site/LegalPage";
import { getBusiness } from "@/lib/settings/business";
import { getPublicSetting } from "@/lib/data/public";

export const metadata: Metadata = { title: "Terms of service", alternates: { canonical: "/terms" } };

export default async function TermsPage() {
  const b = await getBusiness();
  const [deposit, validity] = await Promise.all([
    getPublicSetting<number>("depositPercent", 50),
    getPublicSetting<number>("quoteValidityDays", 3),
  ]);
  return (
    <LegalPage title="Terms of service" updated="9 December 2026">
      <p>These terms apply to work done by {site.name} ({site.altName}), {b.suburb}, {b.city}, {b.country}. Registration number: {b.businessRegistration}.</p>
      <h2>1. Quotes</h2>
      <p>Every project starts with a written quote based on our published rates. The quote states the price, currency, deposit, timeline and number of included revision rounds. Quotes are valid for {validity} days; after that, prices may be re-quoted.</p>
      <h2>2. Deposit</h2>
      <p>Work begins once the {deposit}% deposit shown on your quote is paid. The deposit reserves studio time and covers work started on your project, so <strong>deposits are non-refundable</strong>. The remaining {100 - deposit}% is due before final files are released.</p>
      <h2>3. Revisions</h2>
      <ul>
        <li>Each package includes the number of revision rounds stated on your quote.</li>
        <li>A revision round is one set of consolidated changes to the current design.</li>
        <li>Extra rounds are charged at the published extra-revision rate, and only after you agree.</li>
      </ul>
      <h2>4. Delivery and payment</h2>
      <p>Previews are shared in your client portal. Final files are released once the balance is paid in full.</p>
      <h2>5. Ownership</h2>
      <p>When the final invoice is paid in full, ownership of the final approved artwork transfers to you. Until then it remains ours. Unused concepts stay with us. We may show completed work in our portfolio only with your recorded approval.</p>
      <h2>6. Your materials</h2>
      <p>You confirm you have the right to use any logos, photos, fonts or text you send us for your project.</p>
      <h2>7. Contact</h2>
      <p>Questions about these terms: WhatsApp {b.phone} or email {b.email}. We reply within one working day.</p>
    </LegalPage>
  );
}
