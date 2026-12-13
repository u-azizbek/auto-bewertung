import Link from "next/link";

import { Icon } from "./icons";

const SIZES = {
  sm: "h-11 px-5 text-[15px]",
  lg: "h-13 px-7 text-base",
};

export function LoginLink({ size = "sm" }: { size?: keyof typeof SIZES }) {
  return (
    <Link
      href="/login"
      className={`group inline-flex items-center gap-2 rounded-full bg-signal font-medium text-deep shadow-[0_10px_40px_-10px_rgba(255,92,138,0.9),inset_0_1px_0_rgba(255,255,255,0.45)] transition hover:bg-[#ff7aa0] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky ${SIZES[size]}`}
    >
      Log in
      <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
