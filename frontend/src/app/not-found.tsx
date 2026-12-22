import type { Metadata } from "next";
import Link from "next/link";

import { Backdrop } from "@/components/home/backdrop";
import { Icon, type IconName } from "@/components/home/icons";
import { SiteFooter } from "@/components/home/site-footer";
import { SiteHeader } from "@/components/home/site-header";

export const metadata: Metadata = {
  title: "Page not found · auto-bewertung",
};

const PLACES: { href: string; icon: IconName; title: string; text: string }[] = [
  { href: "/", icon: "sparkle", title: "Home", text: "What auto-bewertung does and how it works" },
  { href: "/dashboard", icon: "inbox", title: "Dashboard", text: "Your reviews, drafts and replies" },
  { href: "/signup", icon: "voice", title: "Create an account", text: "Start replying to reviews in minutes" },
];

export default function NotFound() {
  return (
    <div data-page="home" className="relative flex-1 overflow-x-clip bg-ground font-display text-ink">
      <Backdrop />
      <SiteHeader />
      <main className="relative mx-auto max-w-[1240px] px-4 pt-20 pb-28 sm:px-6 lg:px-8 lg:pt-28">
        <div className="mx-auto max-w-2xl text-center">
          <p className="glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium text-ink/70">
            <span className="size-1.5 rounded-full bg-brand" />
            Error 404
          </p>
          <h1 className="mt-6 text-[40px] leading-[1.05] font-light tracking-tight text-balance sm:text-[56px]">
            This page left no review behind
          </h1>
          <p className="mt-5 text-lg text-ink/65 text-pretty">
            The link may be old or mistyped. Here are a few places that do exist.
          </p>
        </div>

        <ul className="mx-auto mt-14 grid max-w-4xl gap-4 sm:grid-cols-3">
          {PLACES.map((place) => (
            <li key={place.href}>
              <Link
                href={place.href}
                className="glass group flex h-full flex-col rounded-3xl p-6 transition hover:-translate-y-0.5 hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
              >
                <span className="grid size-11 place-items-center rounded-2xl bg-brand/10 text-brand">
                  <Icon name={place.icon} className="size-5.5" />
                </span>
                <span className="mt-5 flex items-center gap-1.5 text-lg font-medium">
                  {place.title}
                  <Icon name="arrow" className="size-4 text-ink/40 transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                </span>
                <span className="mt-1.5 text-[15px] text-ink/60">{place.text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  );
}
