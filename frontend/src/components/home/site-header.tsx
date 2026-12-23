import Link from "next/link";

import { LoginLink, SignupLink } from "./login-link";
import { Logo } from "./logo";

export const NAV = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#safety", label: "Safety" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-4 pt-4 sm:px-6">
      <div className="glass mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 rounded-full bg-surface pl-3 pr-2.5">
        <Logo />
        <nav aria-label="Page sections" className="hidden gap-1 text-[15px] text-ink/70 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-full px-4 py-2.5 transition hover:bg-ink/8 hover:text-ink"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <span className="hidden sm:contents">
            <LoginLink />
          </span>
          <SignupLink />
        </div>
      </div>
    </header>
  );
}
