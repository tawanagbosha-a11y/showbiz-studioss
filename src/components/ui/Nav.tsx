import Link from "next/link";
import { Suspense } from "react";
import { mainNav } from "@/config/navigation";
import { Button } from "./Button";
import { Logo } from "./Logo";
import { MobileMenu } from "./MobileMenu";

/** Sticky top bar. Desktop: inline links. Phone: menu button + full-screen panel. */
export function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-midnight/95">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-ice focus:px-4 focus:py-2 focus:text-midnight"
      >
        Skip to content
      </a>
      <nav aria-label="Main" className="container-site flex h-16 items-center justify-between gap-6 sm:h-20">
        <Logo height={40} priority />
        <ul className="hidden items-center gap-6 lg:flex">
          {mainNav.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="text-sm font-semibold text-muted transition-colors hover:text-ice aria-[current=page]:text-ice"
              >
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <Button href="/quote" size="sm" className="hidden sm:inline-flex">
            Get a quote
          </Button>
          <Suspense
            fallback={<span aria-hidden className="grid h-11 w-11 rounded-xs border-2 border-line lg:hidden" />}
          >
            <MobileMenu />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}
