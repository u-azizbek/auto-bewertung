"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Logo } from "@/components/home/logo";
import { relativeTime } from "@/lib/format";

import { Icon, type IconName } from "./icons";
import { locationName, useDashboard } from "./store";
import { ShortcutsHelp } from "./shortcuts-help";
import { TabTitleCount } from "./tab-title-count";
import { Avatar, Button, ButtonLink, CountPill, cx, Spinner } from "./ui";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  badge?: "needsReply" | "drafted" | "alerts";
}

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: "grid" },
      { href: "/dashboard/inbox", label: "Review inbox", icon: "inbox", badge: "needsReply" },
      { href: "/dashboard/approvals", label: "Pending approvals", icon: "approve", badge: "drafted" },
      { href: "/dashboard/alerts", label: "Alerts", icon: "bell", badge: "alerts" },
    ],
  },
  {
    title: "Insights",
    items: [
      { href: "/dashboard/insights", label: "Customer sentiment", icon: "smile" },
      { href: "/dashboard/analytics", label: "Performance", icon: "chart" },
      { href: "/dashboard/reports", label: "Reports", icon: "report" },
    ],
  },
  {
    title: "Manage",
    items: [
      { href: "/dashboard/locations", label: "Locations", icon: "pin" },
      { href: "/dashboard/ai-settings", label: "AI assistant", icon: "wand" },
      { href: "/dashboard/settings", label: "Account settings", icon: "sliders" },
    ],
  },
];

/** Closes on outside click and Escape. */
function useDismiss<T extends HTMLElement>(open: boolean, close: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  // Close the mobile drawer after navigating.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMenuOpen(false);
  }

  return (
    <div className="relative flex min-h-dvh flex-1 bg-ground font-display text-ink">
      <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="glow-brand absolute -top-80 right-[-10%] size-[900px] opacity-60" />
        <div className="glow-action absolute top-[55%] left-[10%] size-[700px] opacity-50" />
      </div>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-[272px] shrink-0 border-r border-ink/6 bg-surface lg:block">
        <Sidebar />
      </aside>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-ink/30 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <aside className="animate-fade-up absolute inset-y-0 left-0 w-[288px] border-r border-ink/8 bg-surface">
            <Sidebar />
          </aside>
        </div>
      )}

      <div className="relative flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMenuOpen(true)} />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pt-6 pb-16 sm:px-6 lg:px-8">{children}</main>
      </div>
      <Toaster />
      <TabTitleCount />
    </div>
  );
}

function Sidebar() {
  const pathname = usePathname();
  const { counts: c, alerts, me, org, locations, logOut } = useDashboard();
  const counts = { needsReply: c.needs_reply, drafted: c.drafted, alerts: alerts.filter((a) => !a.read).length };

  return (
    <div className="dash-scroll flex h-full flex-col overflow-y-auto px-4 py-5">
      <div className="px-2">
        <Logo />
      </div>

      <OrganizationSwitcher locationCount={locations.length} />

      <nav aria-label="Dashboard" className="mt-6 space-y-6">
        {NAV.map((group) => (
          <div key={group.title}>
            <p className="px-3 text-[12px] font-medium tracking-wider text-ink/35 uppercase">{group.title}</p>
            <ul className="mt-2 space-y-0.5">
              {group.items.map((item) => {
                const active = item.href === "/dashboard" ? pathname === item.href : pathname.startsWith(item.href);
                const count = item.badge ? counts[item.badge] : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "group flex h-11 items-center gap-3 rounded-2xl px-3 text-[15px] transition focus-visible:outline-2 focus-visible:outline-brand",
                        active
                          ? "bg-linear-to-r from-brand/20 to-brand/5 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.08),inset_3px_0_0_#2563eb]"
                          : "text-ink/60 hover:bg-ink/6 hover:text-ink",
                      )}
                    >
                      <Icon name={item.icon} className={cx("size-[18px]", active ? "text-brand" : "text-ink/45 group-hover:text-ink/80")} />
                      <span className="flex-1 truncate">{item.label}</span>
                      <CountPill count={count} tone={item.badge === "drafted" ? "brand" : "action"} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="mt-auto pt-6">
        {org && (org.is_simulation || !org.ai_connected) && (
          <div className="rounded-2xl border border-brand/20 bg-linear-to-br from-brand/12 to-transparent p-4">
            <p className="flex items-center gap-2 text-sm font-medium text-brand">
              <Icon name="sparkle" className="size-4" />
              {org.is_simulation ? "Simulation data" : "Template drafts"}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink/55">
              {org.is_simulation
                ? "Real public Google reviews from Hawaiʻi, with made-up business names. Replies are never sent to Google."
                : "Drafts are written from templates until the AI model is connected."}
            </p>
          </div>
        )}
        <div className="mt-4 flex items-center gap-3 rounded-2xl px-2 py-2">
          <Avatar name={me?.full_name ?? me?.email ?? "?"} size="sm" />
          <span className="min-w-0 flex-1 text-sm leading-tight">
            <span className="block truncate font-medium">{me?.full_name ?? me?.email ?? "…"}</span>
            <span className="text-ink/45 capitalize">{org?.role ?? "member"}</span>
          </span>
          <Button variant="ghost" size="icon" icon="logout" aria-label="Log out" onClick={logOut} className="size-9" />
        </div>
      </div>
    </div>
  );
}

function OrganizationSwitcher({ locationCount }: { locationCount: number }) {
  const { me, org, orgId, setOrgId } = useDashboard();
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const orgs = me?.organizations ?? [];
  const name = org?.name ?? orgs.find((o) => o.id === orgId)?.name ?? "…";
  const many = orgs.length > 1;
  const card = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-action/40 to-action/10 text-brand-ink">
        <Icon name="store" className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1 text-left text-sm leading-tight">
        <span className="block truncate font-medium">{name}</span>
        <span className="text-ink/45">
          {locationCount} {locationCount === 1 ? "location" : "locations"}
        </span>
      </span>
    </>
  );
  if (!many) return <div className="well mt-6 flex items-center gap-3 rounded-2xl p-3">{card}</div>;
  return (
    <div ref={ref} className="relative mt-6">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="well flex w-full items-center gap-3 rounded-2xl p-3 transition hover:border-ink/15 focus-visible:outline-2 focus-visible:outline-brand"
      >
        {card}
        <Icon name="chevronDown" className={cx("size-4 shrink-0 text-ink/50 transition", open && "rotate-180")} />
      </button>
      {open && (
        <ul role="listbox" aria-label="Organization" className="popover animate-fade-up absolute top-[calc(100%+8px)] right-0 left-0 z-40 rounded-2xl p-1.5">
          {orgs.map((o) => (
            <li key={o.id} role="option" aria-selected={o.id === orgId}>
              <button
                type="button"
                onClick={() => {
                  setOrgId(o.id);
                  setOpen(false);
                }}
                className={cx("flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition", o.id === orgId ? "bg-ink/8" : "hover:bg-ink/5")}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{o.name}</span>
                  <span className="text-[12px] text-ink/45 capitalize">
                    {o.role}
                    {o.is_simulation && " · simulation"}
                  </span>
                </span>
                {o.id === orgId && <Icon name="check" className="size-4 text-brand" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { syncReviews } = useDashboard();
  const [syncing, setSyncing] = useState(false);
  return (
    <header className="sticky top-0 z-30 border-b border-ink/6 bg-ground/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-[1400px] items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
        <span className="lg:hidden">
          <Button variant="ghost" size="icon" icon="menu" aria-label="Open menu" onClick={onMenu} />
        </span>
        <LocationSwitcher />
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden sm:contents">
            <Button
              variant="secondary"
              size="sm"
              disabled={syncing}
              onClick={async () => {
                setSyncing(true);
                await syncReviews();
                setSyncing(false);
              }}
            >
              {syncing ? <Spinner /> : <Icon name="refresh" className="size-4" />}
              {syncing ? "Syncing…" : "Sync reviews"}
            </Button>
          </span>
          <span className="hidden md:contents">
            <ButtonLink href="/dashboard/locations?add=1" variant="brand" size="sm" icon="plus">
              Add location
            </ButtonLink>
          </span>
          <ShortcutsHelp />
          <NotificationBell />
        </div>
      </div>
    </header>
  );
}

function LocationSwitcher() {
  const { locations, locationId, setLocationId } = useDashboard();
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const total = locations.reduce((n, l) => n + l.waiting, 0);
  const waiting = (id: string) => (id === "all" ? total : (locations.find((l) => l.id === id)?.waiting ?? 0));
  const current = locations.find((l) => l.id === locationId);
  const options = [
    { id: "all", name: "All locations", city: `${locations.length} ${locations.length === 1 ? "location" : "locations"}` },
    ...locations,
  ];

  return (
    <div ref={ref} className="relative min-w-0">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="well flex h-11 min-w-0 items-center gap-2.5 rounded-full py-1 pr-3 pl-1.5 text-left transition hover:border-ink/15 focus-visible:outline-2 focus-visible:outline-brand"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-linear-to-br from-brand/40 to-brand/10 text-brand">
          <Icon name={current ? "pin" : "store"} className="size-4" />
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-medium">{locationName(locations, locationId)}</span>
          <span className="hidden truncate text-[12px] text-ink/45 sm:block">{current ? current.city : "Viewing every location"}</span>
        </span>
        <Icon name="chevronDown" className={cx("size-4 shrink-0 text-ink/50 transition", open && "rotate-180")} />
      </button>
      {open && (
        <ul role="listbox" aria-label="Location" className="popover animate-fade-up absolute top-[calc(100%+8px)] left-0 z-40 w-72 rounded-2xl p-1.5">
          {options.map((l) => {
            const selected = l.id === locationId;
            return (
              <li key={l.id} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    setLocationId(l.id);
                    setOpen(false);
                  }}
                  className={cx(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition",
                    selected ? "bg-ink/8" : "hover:bg-ink/5",
                  )}
                >
                  <Icon name={l.id === "all" ? "store" : "pin"} className="size-4 text-brand" />
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-medium">{l.name}</span>
                    <span className="text-[12px] text-ink/45">{l.city}</span>
                  </span>
                  <CountPill count={waiting(l.id)} tone="muted" />
                  {selected && <Icon name="check" className="size-4 text-brand" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const ALERT_ICON = { critical: "alert", warning: "alert", info: "info", good: "check" } as const;
const ALERT_TONE = {
  critical: "text-error bg-error/12",
  warning: "text-warning bg-warning/12",
  info: "text-brand bg-brand/12",
  good: "text-success bg-success/12",
};

function NotificationBell() {
  const { alerts, setAlertRead, markAllAlertsRead } = useDashboard();
  const [open, setOpen] = useState(false);
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  const unread = alerts.filter((a) => !a.read);
  const latest = alerts.slice(0, 6);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={`Notifications, ${unread.length} unread`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="well relative grid size-11 place-items-center rounded-full text-ink/75 transition hover:text-ink focus-visible:outline-2 focus-visible:outline-brand"
      >
        <Icon name="bell" className="size-5" />
        {unread.length > 0 && (
          <span className="absolute -top-0.5 -right-0.5 grid size-5 place-items-center rounded-full bg-action text-[11px] font-semibold text-white ring-2 ring-ground">
            {unread.length}
          </span>
        )}
      </button>
      {open && (
        <div className="popover animate-fade-up absolute top-[calc(100%+8px)] right-0 z-40 w-[min(380px,calc(100vw-2rem))] rounded-2xl">
          <div className="flex items-center justify-between border-b border-ink/8 px-4 py-3">
            <p className="font-medium">Notifications</p>
            {unread.length > 0 && (
              <button type="button" onClick={markAllAlertsRead} className="text-sm text-brand hover:underline">
                Mark all as read
              </button>
            )}
          </div>
          <ul className="dash-scroll max-h-96 overflow-y-auto p-1.5">
            {latest.length === 0 && <li className="px-3 py-8 text-center text-sm text-ink/45">Nothing needs your attention.</li>}
            {latest.map((a) => (
              <li key={a.id}>
                <Link
                  href={a.href ?? "/dashboard/alerts"}
                  onClick={() => {
                    setAlertRead(a.id, true);
                    setOpen(false);
                  }}
                  className="flex gap-3 rounded-xl px-2.5 py-2.5 transition hover:bg-ink/5"
                >
                  <span className={cx("grid size-8 shrink-0 place-items-center rounded-full", ALERT_TONE[a.kind])}>
                    <Icon name={ALERT_ICON[a.kind]} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-sm leading-snug">
                    <span className={cx("block", a.read ? "text-ink/70" : "font-medium")}>{a.title}</span>
                    <span className="text-[12px] text-ink/40">{relativeTime(a.created_at)}</span>
                  </span>
                  {!a.read && <span aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-action" />}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/dashboard/alerts" onClick={() => setOpen(false)} className="block border-t border-ink/8 px-4 py-3 text-center text-sm text-brand hover:bg-ink/4">
            View all alerts
          </Link>
        </div>
      )}
    </div>
  );
}

function Toaster() {
  const { toasts, dismissToast } = useDashboard();
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((t) => (
        <div key={t.id} className="popover animate-toast-in pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 text-sm">
          <span
            className={cx(
              "grid size-7 shrink-0 place-items-center rounded-full",
              t.tone === "success" ? "bg-success/15 text-success" : t.tone === "error" ? "bg-error/15 text-error" : "bg-brand/15 text-brand",
            )}
          >
            <Icon name={t.tone === "success" ? "check" : t.tone === "error" ? "alert" : "info"} className="size-4" />
          </span>
          <span className="flex-1">{t.text}</span>
          <button type="button" aria-label="Dismiss" onClick={() => dismissToast(t.id)} className="text-ink/40 hover:text-ink">
            <Icon name="x" className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
