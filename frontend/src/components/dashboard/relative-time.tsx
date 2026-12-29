"use client";

import { useSyncExternalStore } from "react";

import { formatDate, formatTime, relativeTime } from "@/lib/format";

// One shared clock for every <RelativeTime>, ticking once a minute.
let minute = Math.floor(Date.now() / 60_000);
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    timer = setInterval(() => {
      const now = Math.floor(Date.now() / 60_000);
      if (now === minute) return;
      minute = now;
      listeners.forEach((l) => l());
    }, 15_000);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** Full date and time, as shown on hover: "20 Dec 2026, 08:55". */
export function fullDateTime(t: number | string | Date) {
  return `${formatDate(t, true)}, ${formatTime(t)}`;
}

/**
 * "5 min ago", kept up to date every minute, with the exact date and time on
 * hover and in a machine-readable <time> element.
 */
export function RelativeTime({ at, className }: { at: number | string | Date; className?: string }) {
  useSyncExternalStore(
    subscribe,
    () => minute,
    () => minute,
  );
  const date = at instanceof Date ? at : new Date(at);
  return (
    <time dateTime={date.toISOString()} title={fullDateTime(date)} className={className}>
      {relativeTime(date)}
    </time>
  );
}
