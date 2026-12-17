"use client";

import { startTransition, useActionState, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { AdminResult } from "@/lib/admin/action";
import { TOAST_EVENT, type ToastDetail } from "./Toast";

/**
 * Form wrapper for admin Server Actions: shows "Saving…" then the result (inline + toast).
 * Unlike a plain <form action>, typed values are kept when the server says no, so nothing
 * has to be re-entered. `resetOnSuccess` clears "add new" forms after they save.
 */
export function AdminForm({
  action, children, submit = "Save", className, resetOnSuccess = false,
}: {
  action: (prev: AdminResult, f: FormData) => Promise<AdminResult>;
  children: ReactNode;
  submit?: string;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(async (prev: AdminResult, f: FormData) => {
    const r = await action(prev, f);
    // Announce now: the refreshed page may remove this form (e.g. a quote row that became a project)
    if (r) window.dispatchEvent(new CustomEvent<ToastDetail>(TOAST_EVENT, { detail: { ok: r.ok, message: r.message } }));
    if (r?.ok && resetOnSuccess) ref.current?.reset();
    return r;
  }, null);
  return (
    <form
      ref={ref}
      className={cn("flex flex-col gap-4", className)}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : submit}</Button>
        {state && (
          <p className={cn("text-sm font-semibold", state.ok ? "text-success" : "text-danger")}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
