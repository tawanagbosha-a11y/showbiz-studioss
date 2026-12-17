import type { Metadata } from "next";
import { site } from "@/config/site";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AcceptQuote } from "@/components/site/AcceptQuote";
import { Badge } from "@/components/ui/Stamp";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { Section } from "@/components/ui/Section";
import { WhatsAppIcon } from "@/components/ui/WhatsAppButton";
import { waLink } from "@/config/business";
import { getBusiness } from "@/lib/settings/business";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { getQuoteByToken, isExpired } from "@/lib/quotes/get";

export const metadata: Metadata = { title: "Your quote", robots: { index: false, follow: false } };

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });

async function QuoteView({ params }: { params: PageProps<"/quote/[token]">["params"] }) {
  const b = await getBusiness();
  const whatsappLink = (m?: string) => waLink(b, m);
  const { token } = await params;
  const q = await getQuoteByToken(token);
  if (!q) notFound();

  const expired = isExpired(q);
  const unpricedNames = q.unpricedServices.length
    ? (await db.service.findMany({ where: { slug: { in: q.unpricedServices } }, select: { name: true } })).map((s) => s.name)
    : [];
  const m = (minor: number) => formatMoney(minor, q.currency);
  const balance = q.totalMinor - q.depositMinor;

  return (
    <article aria-labelledby="quote-title" className="mx-auto max-w-3xl">
      <div className="rounded-sm border border-line bg-midnight shadow-lift">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-line p-6 sm:p-8">
          <Logo height={56} href={null} />
          <div className="text-right">
            <p className="eyebrow">Quote</p>
            <h1 id="quote-title" className="heading text-h2 text-ice">{q.number}</h1>
            <p className="mt-1 text-sm text-muted">Issued {dateFmt.format(q.createdAt)}</p>
            <p className={expired ? "text-sm font-semibold text-danger" : "text-sm text-mist"}>
              {expired ? "Expired " : "Valid until "}{dateFmt.format(q.validUntil)}
            </p>
          </div>
        </header>

        <div className="grid gap-4 border-b border-line p-6 text-sm sm:grid-cols-2 sm:p-8">
          <div>
            <p className="eyebrow mb-2">Prepared for</p>
            <p className="text-ice">{q.enquiry?.name}</p>
            {q.enquiry?.company && <p className="text-muted">{q.enquiry.company}</p>}
          </div>
          <div className="sm:text-right">
            <p className="eyebrow mb-2">From</p>
            <p className="text-ice">{site.name}</p>
            <p className="text-muted">{b.suburb}, {b.city} · {b.phone}</p>
          </div>
        </div>

        <div className="relative overflow-x-auto p-6 sm:p-8">
          <table className="w-full text-sm">
            <caption className="sr-only">Quote items</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-[0.12em] text-muted">
                <th scope="col" className="pb-3 font-semibold">Item</th>
                <th scope="col" className="pb-3 text-right font-semibold">Qty</th>
                <th scope="col" className="hidden pb-3 text-right font-semibold sm:table-cell">Unit</th>
                <th scope="col" className="pb-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {q.items.map((i) => (
                <tr key={i.id} className="border-b border-line/60">
                  <td className="py-3 text-ice">{i.description}</td>
                  <td className="py-3 text-right tabular-nums">{i.quantity}</td>
                  <td className="hidden py-3 text-right tabular-nums text-muted sm:table-cell">{m(i.unitMinor)}</td>
                  <td className="py-3 text-right tabular-nums text-ice">{m(i.totalMinor)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="tabular-nums">
              <tr><th scope="row" colSpan={2} className="pt-4 text-left font-normal text-muted sm:hidden">Subtotal</th><th scope="row" colSpan={3} className="hidden pt-4 text-left font-normal text-muted sm:table-cell">Subtotal</th><td className="pt-4 text-right">{m(q.subtotalMinor)}</td></tr>
              {q.taxMinor > 0 && <tr><th scope="row" colSpan={3} className="pt-2 text-left font-normal text-muted">Tax</th><td className="pt-2 text-right">{m(q.taxMinor)}</td></tr>}
              <tr><th scope="row" colSpan={3} className="pt-3 text-left font-bold text-ice">Total ({q.currency})</th><td className="pt-3 text-right font-display text-h3 text-sky">{m(q.totalMinor)}</td></tr>
              <tr><th scope="row" colSpan={3} className="pt-2 text-left font-normal text-mist">Deposit to start ({q.depositPct}%, non-refundable)</th><td className="pt-2 text-right text-ice">{m(q.depositMinor)}</td></tr>
              <tr><th scope="row" colSpan={3} className="pt-1 text-left font-normal text-muted">Balance before final files</th><td className="pt-1 text-right text-muted">{m(balance)}</td></tr>
            </tfoot>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-line p-6 text-sm text-muted sm:p-8">
          {q.revisionLimit != null && <p>Includes up to <span className="text-ice">{q.revisionLimit} revision rounds</span>.</p>}
          {q.rush && <p>Rush delivery included.</p>}
          {q.unpricedServices.length > 0 && (
            <p><span className="text-ice">Also requested (priced separately):</span> {unpricedNames.join(", ")}. We&apos;ll send these figures within one working day.</p>
          )}
          {q.notes && <Badge tone="placeholder" className="self-start">Provisional figures</Badge>}
          <p>Prices from our published rates. See our <a href="/terms" className="text-sky underline">terms</a> for deposits, revisions and file ownership.</p>
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-6">
        {q.status === "ACCEPTED" ? (
          <p role="status" className="rounded-sm border-2 border-success px-5 py-4 text-success">
            Accepted on {dateFmt.format(q.acceptedAt ?? q.updatedAt)}. Thank you!
          </p>
        ) : !expired ? (
          <AcceptQuote token={token} number={q.number} depositPct={q.depositPct} depositLabel={m(q.depositMinor)} />
        ) : null}
        <div className="flex flex-wrap gap-3">
          <Button href={`/quote/${token}/pdf`} size="lg" variant="secondary" prefetch={false}>Download PDF</Button>
          {!expired ? (
            <Button href={whatsappLink(`Hi Showbiz Studios, I have a question about quote ${q.number}.`)} variant="whatsapp" size="lg">
              <WhatsAppIcon /> Ask on WhatsApp
            </Button>
          ) : (
            <Button href="/quote" variant="secondary" size="lg">Request a new quote</Button>
          )}
        </div>
      </div>
      <p className="mt-4 text-sm text-muted">Save this page: the link is private to you. We reply within one working day.</p>
    </article>
  );
}

export default function QuoteTokenPage(props: PageProps<"/quote/[token]">) {
  return (
    <Section tone="navy" grain>
      <Suspense fallback={<p className="text-muted">Loading your quote…</p>}>
        <QuoteView params={props.params} />
      </Suspense>
    </Section>
  );
}
