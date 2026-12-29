"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { Button, Modal } from "./ui";

const noopSubscribe = () => () => {};

function useIsMac() {
  return useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => false,
  );
}

function isTyping(target: EventTarget | null) {
  const t = target as HTMLElement | null;
  return !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      {keys.map((k) => (
        <kbd
          key={k}
          className="min-w-7 rounded-lg border border-ink/12 bg-surface px-2 py-0.5 text-center font-sans text-[13px] text-ink/70 shadow-[0_1px_0_rgb(15_23_42/0.08)]"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}

/** Press "?" anywhere in the dashboard (or use the top-bar button) to see the keyboard shortcuts. */
export function ShortcutsHelp() {
  const [open, setOpen] = useState(false);
  const mac = useIsMac();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "?" || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rows: { keys: string[]; label: string }[] = [
    { keys: ["/"], label: "Search the review inbox" },
    { keys: [mac ? "⌘" : "Ctrl", "Enter"], label: "Publish the reply you're writing" },
    { keys: ["Esc"], label: "Leave an empty search box or close a dialog" },
    { keys: ["?"], label: "Show this list" },
  ];

  return (
    <>
      <span className="hidden sm:contents">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Keyboard shortcuts"
          aria-keyshortcuts="?"
          title="Keyboard shortcuts (?)"
          onClick={() => setOpen(true)}
        >
          <span aria-hidden className="text-[15px] font-medium">
            ?
          </span>
        </Button>
      </span>
      <Modal open={open} onClose={() => setOpen(false)} title="Keyboard shortcuts" description="Work through the inbox without the mouse.">
        <ul className="divide-y divide-ink/6">
          {rows.map((r) => (
            <li key={r.label} className="flex items-center justify-between gap-4 py-3 text-[15px] text-ink/75">
              <span>{r.label}</span>
              <Keys keys={r.keys} />
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
