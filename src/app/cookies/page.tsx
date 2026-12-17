import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/site/LegalPage";

export const metadata: Metadata = { title: "Cookie policy", description: "The few cookies Showbiz Studios uses, and why. No advertising or tracking cookies.", alternates: { canonical: "/cookies" } };

// Keep in step with the cookies the code sets (grep for "sbz_").
const COOKIES = [
  { name: "sbz_session", who: "Clients", why: "Keeps you signed in to your client portal.", how: "30 days, or until you sign out" },
  { name: "sbz_2fa", who: "Clients", why: "Remembers that your password was correct while you enter your two-step code.", how: "10 minutes" },
  { name: "sbz_admin", who: "Studio staff", why: "Keeps studio staff signed in to the admin area.", how: "12 hours (30 minutes idle)" },
  { name: "sbz_admin_pending", who: "Studio staff", why: "Password step done, waiting for the two-step code.", how: "10 minutes" },
  { name: "sbz_admin_setup", who: "Studio staff", why: "Used once while a new staff account is set up.", how: "20 minutes" },
];

export default function CookiesPage() {
  return (
    <LegalPage title="Cookie policy" updated="17 December 2026">
      <p>
        A cookie is a small file a website saves in your browser. <strong>We only use cookies that are strictly needed for signing in.</strong> We use no advertising, analytics or tracking cookies, so we don&apos;t ask you to accept a cookie banner. Browsing the public site sets no cookies at all.
      </p>
      <h2>The cookies we use</h2>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-sky">
              <th scope="col" className="py-2 pr-4">Name</th>
              <th scope="col" className="py-2 pr-4">Who gets it</th>
              <th scope="col" className="py-2 pr-4">What it does</th>
              <th scope="col" className="py-2">How long</th>
            </tr>
          </thead>
          <tbody>
            {COOKIES.map((c) => (
              <tr key={c.name} className="border-b border-line/60 align-top">
                <td className="py-2 pr-4 font-mono text-ice">{c.name}</td>
                <td className="py-2 pr-4">{c.who}</td>
                <td className="py-2 pr-4">{c.why}</td>
                <td className="py-2">{c.how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>All of them are first-party, secure (sent only over HTTPS) and hidden from scripts on the page.</p>
      <h2>Other sites</h2>
      <p>When you pay online you go to Paynow&apos;s page, and when you chat with us you use WhatsApp. Those services set their own cookies under their own policies.</p>
      <h2>Turning cookies off</h2>
      <p>You can block cookies in your browser settings. The public site still works; you just can&apos;t sign in to the portal.</p>
      <p>More about your data: <Link href="/privacy" className="underline">privacy policy</Link>.</p>
    </LegalPage>
  );
}
