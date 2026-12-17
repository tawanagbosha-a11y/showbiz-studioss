"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { mainNav } from "@/config/navigation";
import { useBusiness, useWhatsApp } from "@/components/BusinessProvider";
import { Button } from "./Button";

export function MobileMenu() {
  const business = useBusiness();
  const whatsappLink = useWhatsApp();
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // Close when the route changes or Esc is pressed
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((o) => !o)}
        className="grid h-11 w-11 place-items-center rounded-xs border-2 border-line text-ice hover:border-cobalt"
      >
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden>
          {open ? (
            <path d="M3 3l14 14M17 3L3 17" stroke="currentColor" strokeWidth="2" />
          ) : (
            <path d="M2 5h16M2 10h16M2 15h10" stroke="currentColor" strokeWidth="2" />
          )}
        </svg>
      </button>

      <div
        id="mobile-menu"
        hidden={!open}
        className="grain fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-navy sm:top-20"
      >
        <ul className="container-site relative z-10 flex flex-col py-6">
          {mainNav.map((item) => (
            <li key={item.href} className="border-b border-line">
              <Link
                href={item.href}
                className="heading block py-4 text-h3 text-ice"
                aria-current={pathname === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            </li>
          ))}
          <li className="mt-8 flex flex-col gap-3">
            <Button href="/quote" size="lg">Get a quote</Button>
            <Button href={whatsappLink()} variant="secondary" size="lg">WhatsApp {business.phone}</Button>
          </li>
        </ul>
      </div>
    </div>
  );
}
