"use client";

import { useEffect } from "react";

import { useDashboard } from "./store";

const PREFIX = /^\(\d+\+?\) /;

/**
 * Puts the number of reviews waiting for a reply in front of the browser tab
 * title, like "(12) Review inbox · auto-bewertung", so it shows in other tabs.
 */
export function TabTitleCount() {
  const { counts } = useDashboard();
  const waiting = counts.needs_reply;

  useEffect(() => {
    const label = waiting > 99 ? "99+" : String(waiting);
    const apply = () => {
      const base = document.title.replace(PREFIX, "");
      const next = waiting > 0 ? `(${label}) ${base}` : base;
      if (document.title !== next) document.title = next;
    };
    apply();
    // Next.js sets a new title on every page change, so re-apply it after that.
    const head = document.querySelector("head");
    const observer = new MutationObserver(apply);
    if (head) observer.observe(head, { subtree: true, childList: true, characterData: true });
    return () => {
      observer.disconnect();
      document.title = document.title.replace(PREFIX, "");
    };
  }, [waiting]);

  return null;
}
