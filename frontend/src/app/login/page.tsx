import type { Metadata } from "next";
import Link from "next/link";

import { Backdrop } from "@/components/home/backdrop";
import { Icon, IconTile, type IconName } from "@/components/home/icons";
import { Logo } from "@/components/home/logo";

import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Log in · auto-bewertung",
};

const AFTER_LOGIN: { icon: IconName; text: string }[] = [
  { icon: "inbox", text: "See new reviews from every location in one inbox" },
  { icon: "sparkle", text: "Read, edit and approve the AI's draft replies" },
  { icon: "check", text: "Publish your replies back to Google" },
];

export default function LoginPage() {
  return (
    <div
      data-page="home"
      className="relative flex flex-1 flex-col overflow-x-clip bg-deep font-display text-white"
    >
      <Backdrop />
      <header className="relative mx-auto flex w-full max-w-[1240px] items-center justify-between gap-4 px-4 pt-6 sm:px-6 lg:px-8">
        <Logo />
        <Link
          href="/"
          className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-[15px] text-white/70 transition hover:bg-white/8 hover:text-white"
        >
          <Icon name="arrow" className="size-4 rotate-180" />
          Back to home
        </Link>
      </header>

      <main className="relative mx-auto grid w-full max-w-[1240px] flex-1 items-center gap-16 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:px-8 lg:py-20">
        <section className="hidden lg:block">
          <p className="text-[52px] leading-[1.05] font-light tracking-tight">Welcome back.</p>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-white/65">
            Your review inbox is one step away. After you log in you can:
          </p>
          <ul className="mt-10 space-y-5">
            {AFTER_LOGIN.map((item) => (
              <li key={item.text} className="flex items-center gap-4 text-[17px] text-white/85">
                <IconTile name={item.icon} />
                {item.text}
              </li>
            ))}
          </ul>
        </section>
        <LoginForm />
      </main>
    </div>
  );
}
