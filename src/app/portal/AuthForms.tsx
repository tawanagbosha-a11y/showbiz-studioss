"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import {
  changePassword, completePasswordReset, finishTwoFactor, requestPasswordReset, signInWithPassword, startTwoFactor,
  submitSecondFactor, turnOffTwoFactor, type FormState, type LinkState, type TwoFaSetup,
} from "@/app/actions/portal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

export function Notice({ state }: { state: FormState }) {
  if (state.status === "error") return <p role="alert" className="text-sm font-semibold text-danger">{state.message}</p>;
  if (state.status === "ok" && state.message) return <p role="status" className="text-sm font-semibold text-sky">{state.message}</p>;
  return null;
}

export function PasswordSignInForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signInWithPassword, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      <Input label="Email" name="email" type="email" autoComplete="username" required defaultValue={state.status === "error" ? state.email : undefined} />
      <Input label="Password" name="password" type="password" autoComplete="current-password" required />
      <Notice state={state} />
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</Button>
        <Link href="/portal/forgot" className="text-sm text-sky underline">Forgot password?</Link>
      </div>
    </form>
  );
}

export function SecondFactorForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(submitSecondFactor, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      <Input label="6-digit code from your authenticator app" name="code" inputMode="numeric" autoComplete="one-time-code" autoFocus required
        hint="Lost your phone? Type one of your backup codes instead (like k3f9-2m8q)." />
      <Notice state={state} />
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Checking…" : "Continue"}</Button></div>
      {state.status === "error" && state.message.includes("sign in again") && <Link href="/portal/login" className="text-sm text-sky underline">Back to sign in</Link>}
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState<LinkState, FormData>(requestPasswordReset, { status: "idle" });
  if (state.status === "sent") {
    return (
      <div role="status" className="rounded-sm border-2 border-electric bg-royal/50 p-6">
        <h2 className="heading text-h3 text-ice">Check your email.</h2>
        <p className="mt-2 text-muted">If that address belongs to a Showbiz client, a reset link is on its way. It works once and expires in 30 minutes.</p>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-5">
      <Input label="Your email" name="email" type="email" autoComplete="email" required error={state.status === "error" ? state.message : undefined} />
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Sending…" : "Email me a reset link"}</Button></div>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(completePasswordReset, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />
      <Input label="New password" name="password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters. A short sentence works well, e.g. 'kits ready by Friday!'" />
      <Input label="Type it again" name="confirm" type="password" autoComplete="new-password" required />
      <Notice state={state} />
      <div><Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Save and sign in"}</Button></div>
    </form>
  );
}

export function ChangePasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changePassword, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-5">
      {hasPassword && <Input label="Current password" name="current" type="password" autoComplete="current-password" required />}
      <Input label={hasPassword ? "New password" : "Password"} name="password" type="password" autoComplete="new-password" required minLength={10} hint="At least 10 characters." />
      <Input label="Type it again" name="confirm" type="password" autoComplete="new-password" required />
      <Notice state={state} />
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : hasPassword ? "Change password" : "Set password"}</Button></div>
    </form>
  );
}

export function TwoFactorSetupForm() {
  const [setup, setSetup] = useState<TwoFaSetup>({ status: "idle" });
  const [starting, start] = useTransition();
  const [state, action, pending] = useActionState<TwoFaSetup, FormData>(finishTwoFactor, { status: "idle" });
  const current = state.status === "idle" ? setup : state;

  if (current.status === "codes") {
    return (
      <div role="status" className="flex flex-col gap-4 rounded-sm border-2 border-electric bg-royal/40 p-6">
        <h3 className="heading text-h3 text-ice">Two-step sign-in is on.</h3>
        <p className="text-muted">Save these backup codes somewhere safe (a password manager, or printed). Each works once if you lose your phone. <strong className="text-ice">You won&apos;t see them again.</strong></p>
        <ul className="grid grid-cols-2 gap-2 font-mono text-lg text-sky">{current.codes.map((c) => <li key={c}>{c}</li>)}</ul>
        <div><Button variant="secondary" onClick={() => navigator.clipboard?.writeText(current.codes.join("\n"))}>Copy codes</Button></div>
      </div>
    );
  }
  if (current.status === "idle" || (current.status === "error" && !current.secret)) {
    return (
      <div className="flex flex-col gap-3">
        {current.status === "error" && <p role="alert" className="text-sm font-semibold text-danger">{current.message}</p>}
        <div><Button disabled={starting} onClick={() => start(async () => setSetup(await startTwoFactor()))}>{starting ? "Preparing…" : "Turn on two-step sign-in"}</Button></div>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-5">
      <ol className="list-decimal space-y-2 pl-5 text-muted">
        <li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…).</li>
        <li>Scan this code, or type the key below.</li>
        <li>Enter the 6-digit code it shows.</li>
      </ol>
      <div className="w-44 rounded-xs bg-white p-2" aria-label="QR code for your authenticator app" role="img" dangerouslySetInnerHTML={{ __html: current.qr ?? "" }} />
      <p className="font-mono text-sm break-all text-sky">{current.secret?.match(/.{1,4}/g)?.join(" ")}</p>
      <Input label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" required error={current.status === "error" ? current.message : undefined} />
      <div><Button type="submit" disabled={pending}>{pending ? "Checking…" : "Confirm"}</Button></div>
    </form>
  );
}

export function TwoFactorOffForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(turnOffTwoFactor, { status: "idle" });
  if (state.status === "ok") return <Notice state={state} />;
  return (
    <form action={action} className="flex flex-col gap-4">
      <Input label="To turn it off, enter a current code (or a backup code)" name="code" autoComplete="one-time-code" required />
      <Notice state={state} />
      <div><Button type="submit" variant="secondary" disabled={pending}>{pending ? "Checking…" : "Turn off"}</Button></div>
    </form>
  );
}
