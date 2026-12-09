"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Accessible modal built on the native <dialog>: focus trap, Esc to close,
 * focus returns to the trigger, background is inert. No extra JS library.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()} // click on backdrop
      aria-labelledby="modal-title"
      className={cn(
        "m-auto w-[min(100%-2rem,32rem)] rounded-sm border border-cobalt bg-navy p-0 text-mist shadow-glow",
        "backdrop:bg-abyss/80 backdrop:backdrop-blur-sm",
        className,
      )}
    >
      <div className="grain flex flex-col gap-4 p-6 sm:p-8">
        <div className="relative z-10 flex items-start justify-between gap-4">
          <h2 id="modal-title" className="heading text-h3 text-ice">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-m-2 grid h-11 w-11 shrink-0 place-items-center rounded-xs text-sky hover:bg-royal hover:text-ice"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden><path d="M2 2l12 12M14 2L2 14" stroke="currentColor" strokeWidth="2" /></svg>
          </button>
        </div>
        <div className="relative z-10">{children}</div>
      </div>
    </dialog>
  );
}
