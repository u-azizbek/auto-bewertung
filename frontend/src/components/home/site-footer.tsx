import Link from "next/link";

import { Logo } from "./logo";
import { NAV } from "./site-header";

export function SiteFooter() {
  return (
    <footer className="relative border-t border-ink/5">
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-6 px-4 py-10 sm:px-6 lg:px-8">
        <div>
          <Logo />
          <p className="mt-3 text-[15px] text-ink/50">
            AI-drafted replies to Google reviews, approved by your team.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-1 text-[15px] text-ink/60">
          {NAV.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-full px-3 py-2.5 hover:text-ink">
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
