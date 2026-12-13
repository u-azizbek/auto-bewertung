import Link from "next/link";

import { Icon } from "./icons";

const SIZES = {
  sm: "h-11 px-5 text-[15px]",
  lg: "h-13 px-7 text-base",
};

/** The main call to action: create an account. */
export function SignupLink({ size = "sm" }: { size?: keyof typeof SIZES }) {
  return (
    <Link
      href="/signup"
      className={`group inline-flex items-center gap-2 rounded-full bg-signal font-medium text-deep shadow-[0_10px_40px_-10px_rgba(255,92,138,0.9),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:bg-[#ff7aa0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky ${SIZES[size]}`}
    >
      Get started
      <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

export function LoginLink({ size = "sm" }: { size?: keyof typeof SIZES }) {
  return (
    <Link
      href="/login"
      className={`glass inline-flex items-center rounded-full font-medium text-white/90 transition hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky ${SIZES[size]}`}
    >
      Log in
    </Link>
  );
}
