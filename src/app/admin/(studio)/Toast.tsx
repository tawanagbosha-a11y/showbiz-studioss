"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

export type ToastDetail = { ok: boolean; message: string };
export const TOAST_EVENT = "sbz-admin-result";

/**
 * Shows the result of the last admin action, even when the form that sent it has
 * disappeared after the page refreshed (e.g. a quote row that just became a project).
 */
export function Toast() {
  const [t, setT] = useState<ToastDetail | null>(null);
  const [last, setLast] = useState({ seq: 0, message: "" }); // kept after the toast hides (tests read it)
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<ToastDetail>).detail;
      setT({ ...d });
      setLast((l) => ({ seq: l.seq + 1, message: d.message }));
    };
    window.addEventListener(TOAST_EVENT, on);
    return () => window.removeEventListener(TOAST_EVENT, on);
  }, []);
  useEffect(() => {
    if (!t?.ok) return; // errors stay until dismissed
    const id = setTimeout(() => setT(null), 8000);
    return () => clearTimeout(id);
  }, [t]);
  return (
    <div id="admin-toast" data-seq={last.seq} data-last={last.message} role={t && !t.ok ? "alert" : "status"} aria-live={t && !t.ok ? "assertive" : "polite"}
      className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex justify-center sm:inset-x-auto sm:right-4">
      {t && (
        <p className={cn("pointer-events-auto flex max-w-xl items-start gap-3 rounded-sm border-2 px-4 py-3 text-sm font-semibold shadow-lg",
          t.ok ? "border-success bg-midnight text-success" : "border-danger bg-midnight text-danger")}>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{t.message}</span>
          <button type="button" onClick={() => setT(null)} className="text-muted hover:text-ice" aria-label="Dismiss">✕</button>
        </p>
      )}
    </div>
  );
}
