import Link from "next/link";

import { Icon } from "./icons";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-full text-[17px] font-medium tracking-tight">
      <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-brand to-[#60a5fa] text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.6)]">
        <Icon name="bubble" className="size-5" />
      </span>
      auto-bewertung
    </Link>
  );
}
