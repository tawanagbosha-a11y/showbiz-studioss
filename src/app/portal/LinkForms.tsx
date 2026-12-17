"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestLoginLink, verifyLoginLink, type LinkState } from "@/app/actions/portal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

export function RequestLinkForm() {
  const [state, action, pending] = useActionState<LinkState, FormData>(requestLoginLink, { status: "idle" });
  if (state.status === "sent") {
    return (
      <div role="status" className="rounded-sm border-2 border-electric bg-royal/50 p-6">
        <h2 className="heading text-h3 text-ice">Check your email.</h2>
        <p className="mt-2 text-muted">If that address belongs to a Showbiz client, a sign-in link is on its way. It works once and expires in 20 minutes.</p>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-5">
      <Input label="Your email" name="email" type="email" autoComplete="email" required error={state.status === "error" ? state.message : undefined} />
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Sending…" : "Email me a sign-in link"}</Button></div>
      <p className="text-sm text-muted">No password to remember: we email you a one-time link.</p>
    </form>
  );
}

export function VerifyLinkForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<LinkState, FormData>(verifyLoginLink, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />
      {state.status === "error" && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {state.message} <Link href="/portal/login" className="text-sky underline">Get a new link</Link>
        </p>
      )}
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Signing you in…" : "Continue to my portal"}</Button></div>
    </form>
  );
}
