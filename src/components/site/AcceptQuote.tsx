"use client";

import { useActionState, useEffect, useRef } from "react";
import { acceptQuoteAction, type AcceptState } from "@/app/actions/accept";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Field";
import { WhatsAppIcon } from "@/components/ui/WhatsAppButton";
import { useWhatsApp } from "@/components/BusinessProvider";

export function AcceptQuote({ token, number, depositLabel, depositPct }: { token: string; number: string; depositLabel: string; depositPct: number }) {
  const whatsappLink = useWhatsApp();
  const [state, action, pending] = useActionState<AcceptState, FormData>(acceptQuoteAction, { status: "idle" });
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.status !== "idle") ref.current?.focus();
  }, [state]);

  if (state.status === "accepted") {
    return (
      <div ref={ref} tabIndex={-1} role="status" className="rounded-sm border-2 border-electric bg-royal/50 p-6 sm:p-8">
        <p className="eyebrow mb-3">Quote accepted</p>
        <h2 className="heading text-h2 text-ice">Welcome to Showbiz Studios.</h2>
        <p className="mt-4 text-muted">Your client ID:</p>
        <p className="mt-2 inline-block border-2 border-dashed border-electric px-4 py-2 font-mono text-2xl font-bold tracking-widest text-sky">{state.clientId}</p>
        <p className="mt-4 max-w-[52ch] text-muted">
          {state.newClient
            ? state.emailed
              ? "We've emailed you a link to set up your client portal. Next step: your deposit invoice, which we'll send shortly."
              : "We couldn't send the welcome email just now. We'll send it shortly, or WhatsApp us."
            : "Welcome back! This quote is now on your account. Sign in to your portal any time."}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button href={whatsappLink(`Hi Showbiz Studios, I've accepted quote ${number}. My client ID is ${state.clientId}.`)} variant="whatsapp">
            <WhatsAppIcon /> Tell us on WhatsApp
          </Button>
          {!state.newClient && <Button href="/portal/login" variant="secondary">Sign in</Button>}
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4 rounded-sm border border-line bg-midnight p-6">
      <input type="hidden" name="token" value={token} />
      <h2 className="heading text-h3 text-ice">Happy with this quote?</h2>
      <Checkbox
        name="agree"
        label={<>I accept quote {number} and the <a href="/terms" className="text-sky underline">terms</a>, including the {depositPct}% deposit of {depositLabel}, which is non-refundable.</>}
      />
      {state.status === "error" && <div ref={ref} tabIndex={-1} role="alert" className="text-sm font-semibold text-danger">{state.message}</div>}
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Accepting…" : "Accept quote"}</Button></div>
    </form>
  );
}
