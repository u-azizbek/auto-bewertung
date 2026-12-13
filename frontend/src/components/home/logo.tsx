import Link from "next/link";

import { Icon } from "./icons";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-full text-[17px] font-medium tracking-tight">
      <span className="grid size-9 place-items-center rounded-xl bg-linear-to-br from-sky to-[#d6f1ff] text-deep shadow-[0_0_28px_-4px_rgba(143,211,255,0.75)]">
        <Icon name="bubble" className="size-5" />
      </span>
      auto-bewertung
    </Link>
  );
}
