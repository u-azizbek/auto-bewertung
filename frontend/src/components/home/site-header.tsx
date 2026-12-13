import { LoginLink, SignupLink } from "./login-link";
import { Logo } from "./logo";

export const NAV = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#safety", label: "Safety" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 px-4 pt-4 sm:px-6">
      <div className="glass mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-4 rounded-full bg-deep/70 pl-3 pr-2.5">
        <Logo />
        <nav aria-label="Page sections" className="hidden gap-1 text-[15px] text-white/70 md:flex">
          {NAV.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-full px-4 py-2.5 transition hover:bg-white/8 hover:text-white"
            >
              {item.label}
            </a>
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
