"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { AdminResult } from "./rates/actions";

/** Form wrapper for admin Server Actions: shows "Saving…" then the result. */
export function AdminForm({
  action, children, submit = "Save", className,
}: {
  action: (prev: AdminResult, f: FormData) => Promise<AdminResult>;
  children: ReactNode;
  submit?: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className={cn("flex flex-col gap-4", className)}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : submit}</Button>
        {state && (
          <p role={state.ok ? "status" : "alert"} className={cn("text-sm font-semibold", state.ok ? "text-success" : "text-danger")}>
            {state.message}
          </p>
        )}
      </div>
    </form>
  );
}
