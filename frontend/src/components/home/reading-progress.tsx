"use client";

import { useEffect, useRef } from "react";

/** A thin brand-colored bar along the top edge that fills as you scroll the page. */
export function ReadingProgress() {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const paint = () => {
      const el = bar.current;
      if (!el) return;
      const room = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = room > 0 ? Math.min(1, Math.max(0, window.scrollY / room)) : 0;
      el.style.transform = `scaleX(${ratio})`;
      el.style.opacity = ratio > 0 ? "1" : "0";
    };
    paint();
    window.addEventListener("scroll", paint, { passive: true });
    window.addEventListener("resize", paint);
    return () => {
      window.removeEventListener("scroll", paint);
      window.removeEventListener("resize", paint);
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px]">
      <div
        ref={bar}
        data-testid="reading-progress"
        style={{ transform: "scaleX(0)" }}
        className="h-full origin-left rounded-r-full bg-brand shadow-[0_0_8px_rgb(37_99_235_/0.55)] opacity-0 transition-opacity duration-300"
      />
    </div>
  );
}
