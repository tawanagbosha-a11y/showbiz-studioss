"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { checkPaymentAction, startPaymentAction, submitProofAction, type PayStatus } from "@/app/actions/payments";
import type { ActionState } from "@/app/actions/project";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Field";
import { cn } from "@/lib/cn";

const idle: ActionState = { status: "idle" };

function Note({ state }: { state: ActionState }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (state.status !== "idle") ref.current?.focus(); }, [state]);
  if (state.status === "idle") return null;
  return (
    <p ref={ref} tabIndex={-1} role={state.status === "error" ? "alert" : "status"}
      className={cn("text-sm font-semibold", state.status === "error" ? "text-danger" : "text-sky")}>
      {state.message}
    </p>
  );
}

export function MobilePayForm({ invoice, phone, total, fee }: { invoice: string; phone: string; total: string; fee: string | null }) {
  const [state, action, pending] = useActionState(startPaymentAction, idle);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="invoice" value={invoice} /><input type="hidden" name="kind" value="mobile" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Wallet" name="method" options={[{ value: "ecocash", label: "EcoCash" }, { value: "onemoney", label: "OneMoney" }]} />
        <Input label="Mobile number" name="phone" type="tel" inputMode="tel" required defaultValue={phone} placeholder="077 123 4567" autoComplete="tel" />
      </div>
      <p className="text-sm text-muted">You pay <strong className="text-ice">{total}</strong>{fee && <> (includes {fee} mobile-money fee)</>}. A prompt pops up on your phone: enter your PIN to approve.</p>
      <Note state={state} />
      <div><Button type="submit" disabled={pending}>{pending ? "Sending prompt…" : `Pay ${total}`}</Button></div>
    </form>
  );
}

export function CardPayForm({ invoice, total, fee }: { invoice: string; total: string; fee: string | null }) {
  const [state, action, pending] = useActionState(startPaymentAction, idle);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="invoice" value={invoice} /><input type="hidden" name="kind" value="card" />
      <p className="text-sm text-muted">You pay <strong className="text-ice">{total}</strong>{fee && <> (includes {fee} card fee)</>}. You&apos;ll type your card details on Paynow&apos;s secure page, never on ours. Local and international Visa/Mastercard accepted.</p>
      <Note state={state} />
      <div><Button type="submit" variant="secondary" disabled={pending}>{pending ? "Opening Paynow…" : `Pay ${total} by card`}</Button></div>
    </form>
  );
}

export function ProofForm({ invoice, due, currency }: { invoice: string; due: string; currency: string }) {
  const [state, action, pending] = useActionState(submitProofAction, idle);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.status === "ok") formRef.current?.reset(); }, [state]);
  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4">
      <input type="hidden" name="invoice" value={invoice} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="How you paid" name="method" options={[{ value: "BANK_TRANSFER", label: "Bank transfer" }, { value: "MOBILE_MONEY", label: "EcoCash / mobile money (send money)" }, { value: "CASH", label: "Cash deposit" }, { value: "OTHER", label: "Other" }]} />
        <Input label={`Amount paid (${currency})`} name="amount" inputMode="decimal" required defaultValue={due} />
        <Input label="Reference" name="reference" hint="The bank or EcoCash transaction reference" className="sm:col-span-2" />
      </div>
      <label className="flex flex-col gap-2 text-sm font-semibold text-mist">
        Proof of payment
        <input type="file" name="proof" required accept=".jpg,.jpeg,.png,.webp,.pdf"
          className="w-full min-w-0 max-w-full text-sm text-muted file:mr-4 file:rounded-xs file:border-0 file:bg-electric file:px-4 file:py-2 file:font-bold file:text-midnight" />
      </label>
      <p className="text-xs text-muted">A screenshot or PDF of the slip/confirmation, up to 20 MB.</p>
      <Note state={state} />
      <div><Button type="submit" size="sm" disabled={pending}>{pending ? "Sending…" : "Send proof"}</Button></div>
    </form>
  );
}

/** Asks every 4 s for up to 5 minutes; Paynow usually confirms within a minute. */
export function PayStatusWatcher({ paymentId, initial, instructions }: { paymentId: string; initial: PayStatus; instructions: string }) {
  const [s, setS] = useState<PayStatus>(initial);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (s.status !== "PENDING" || tries > 75) return;
    const t = setTimeout(async () => { setS(await checkPaymentAction(paymentId)); setTries((n) => n + 1); }, 4000);
    return () => clearTimeout(t);
  }, [s, tries, paymentId]);

  if (s.status === "SUCCEEDED") {
    return (
      <div role="status" className="rounded-sm border border-electric bg-royal/30 p-6">
        <p className="heading text-h3 text-ice">Payment received. Thank you!</p>
        <p className="mt-2 text-mist">Your receipt {s.receipt} is on its way by email.</p>
        <div className="mt-5 flex flex-wrap gap-4">
          {s.receipt && <a href={`/portal/receipts/${s.receipt}/pdf`} className="font-bold text-sky underline">Download receipt (PDF)</a>}
          <Link href="/portal/billing" className="font-bold text-sky underline">Back to invoices</Link>
        </div>
      </div>
    );
  }
  if (s.status === "FAILED" || s.status === "NOT_FOUND") {
    return (
      <div role="alert" className="rounded-sm border border-line bg-midnight p-6">
        <p className="heading text-h3 text-ice">The payment didn&apos;t go through.</p>
        <p className="mt-2 text-mist">{s.note ? `${s.note}. ` : ""}No money was taken for this attempt. You can try again.</p>
        <Link href="/portal/billing" className="mt-5 inline-block font-bold text-sky underline">Back to invoices</Link>
      </div>
    );
  }
  return (
    <div role="status" aria-live="polite" className="rounded-sm border border-line bg-midnight p-6">
      <p className="heading text-h3 text-ice">Waiting for your payment…</p>
      <p className="mt-2 text-mist">{instructions}</p>
      <p className="mt-4 text-sm text-muted">{tries > 75 ? "Still nothing from Paynow. If you approved it, we'll confirm by email shortly. You can close this page." : "This page updates by itself. Don't pay twice."}</p>
    </div>
  );
}
