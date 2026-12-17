"use client";

import { useWhatsApp } from "@/components/BusinessProvider";
import { cn } from "@/lib/cn";

export function WhatsAppIcon({ size = 22 }: { size?: number }) {
  // Simple chat-bubble + handset glyph (own drawing, not the WhatsApp trademark)
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 2.5a9.5 9.5 0 0 0-8.2 14.3L2.5 21.5l4.8-1.3A9.5 9.5 0 1 0 12 2.5Z" />
      <path d="M8.6 7.8c.3-.4.8-.5 1.1-.2l1 1.5c.2.3.2.7-.1 1l-.6.6a6 6 0 0 0 3.3 3.3l.6-.6c.3-.3.7-.3 1-.1l1.5 1c.3.3.2.8-.2 1.1-.9.7-2 .9-3 .4a10 10 0 0 1-5-5c-.5-1-.3-2.1.4-3Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Floating WhatsApp button, bottom-right on every page. Thumb-reachable on phones. */
export function WhatsAppFloat({ message }: { message?: string }) {
  const whatsappLink = useWhatsApp();
  return (
    <a
      href={whatsappLink(message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={"Chat with Showbiz Studios on WhatsApp"}
      data-wa-float
      className={cn(
        "fixed bottom-4 right-4 z-50 flex h-14 items-center gap-2 rounded-stamp border-2 border-midnight bg-ice px-4 text-midnight shadow-glow",
        "transition-transform duration-200 hover:-translate-y-0.5 sm:bottom-6 sm:right-6",
        "pb-[env(safe-area-inset-bottom)]",
      )}
    >
      <WhatsAppIcon size={26} />
      <span className="hidden text-sm font-extrabold uppercase tracking-[0.1em] sm:inline">WhatsApp us</span>
    </a>
  );
}
