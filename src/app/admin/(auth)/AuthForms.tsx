"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";
import { adminSecondFactor, adminSetupConfirm, adminSetupPassword, adminSignIn, type AuthState, type SetupState } from "./actions";

const Err = ({ s }: { s: { status: string; message?: string } }) =>
  s.status === "error" ? <p role="alert" className="text-sm font-semibold text-danger">{s.message}</p> : null;

export function AdminSignInForm() {
  const [s, action, pending] = useActionState<AuthState, FormData>(adminSignIn, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      <Input label="Email" name="email" type="email" autoComplete="username" required defaultValue={s.status === "error" ? s.email : undefined} />
      <Input label="Password" name="password" type="password" autoComplete="current-password" required />
      <Err s={s} />
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Checking…" : "Continue"}</Button></div>
    </form>
  );
}

export function AdminCodeForm() {
  const [s, action, pending] = useActionState<AuthState, FormData>(adminSecondFactor, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      <Input label="6-digit code (or a backup code)" name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus required />
      <Err s={s} />
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Checking…" : "Sign in"}</Button></div>
    </form>
  );
}

export function AdminSetupForm({ token }: { token: string }) {
  const [pw, pwAction, pwPending] = useActionState<SetupState, FormData>(adminSetupPassword, { status: "idle" });
  const [cf, cfAction, cfPending] = useActionState<SetupState, FormData>(adminSetupConfirm, { status: "idle" });
  // The QR comes from the password step; the confirm step only adds "done" or an error under it
  const scan = pw.status === "scan" ? pw : null;
  const cur = cf.status === "done" ? cf : scan ? { ...scan, ...(cf.status === "error" ? { status: "error" as const, message: cf.message } : {}) } : pw;

  if (cur.status === "done") {
    return (
      <div role="status" className="flex flex-col gap-4 rounded-sm border-2 border-electric bg-royal/40 p-6">
        <h2 className="heading text-h3 text-ice">You&apos;re set up.</h2>
        <p className="text-muted">Save these backup codes in a password manager or print them. Each works once if you lose your phone. <strong className="text-ice">They won&apos;t be shown again.</strong></p>
        <ul className="grid grid-cols-2 gap-2 font-mono text-lg text-sky">{cur.codes.map((c) => <li key={c}>{c}</li>)}</ul>
        <div><Button href="/admin">Open the studio dashboard</Button></div>
      </div>
    );
  }
  if (scan && cur.status !== "idle") {
    return (
      <form action={cfAction} className="flex flex-col gap-5">
        <p className="text-muted">Two-step sign-in is required for the studio. Scan this with an authenticator app, then enter the code.</p>
        <div className="w-44 rounded-xs bg-white p-2" role="img" aria-label="QR code for your authenticator app" dangerouslySetInnerHTML={{ __html: scan.qr }} />
        <p className="font-mono text-sm break-all text-sky">{scan.secret.match(/.{1,4}/g)?.join(" ")}</p>
        <Input label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
        <Err s={cur} />
        <div><Button type="submit" disabled={cfPending}>{cfPending ? "Checking…" : "Confirm"}</Button></div>
      </form>
    );
  }
  return (
    <form action={pwAction} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />
      <Input label="Choose a password" name="password" type="password" autoComplete="new-password" required minLength={14} hint="At least 14 characters. A short sentence is easiest." />
      <Input label="Type it again" name="confirm" type="password" autoComplete="new-password" required />
      <Err s={pw} />
      <div><Button type="submit" size="lg" disabled={pwPending}>{pwPending ? "Saving…" : "Next: two-step sign-in"}</Button></div>
    </form>
  );
}
