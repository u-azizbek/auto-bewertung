"use client";

import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/dashboard/icons";
import { locationName, useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, EmptyState, PageHeader, Panel, PanelHeader, Segmented, Toggle, type BadgeTone } from "@/components/dashboard/ui";
import { NOW, type AlertKind } from "@/lib/demo/data";
import { relativeTime } from "@/lib/demo/stats";

const KIND: Record<AlertKind, { label: string; tone: BadgeTone; icon: "alert" | "info" | "check"; ring: string }> = {
  critical: { label: "Urgent", tone: "critical", icon: "alert", ring: "bg-red-400/12 text-red-300" },
  warning: { label: "Warning", tone: "warning", icon: "alert", ring: "bg-amber-300/12 text-amber-200" },
  info: { label: "Info", tone: "info", icon: "info", ring: "bg-sky/12 text-sky" },
  good: { label: "Good news", tone: "good", icon: "check", ring: "bg-emerald-400/12 text-emerald-300" },
};

const RULES = [
  { id: "low", label: "1–2 star reviews", description: "As soon as a low rating comes in", on: true },
  { id: "manual", label: "Reviews that need a person", description: "Legal language, threats or attempts to steer the AI", on: true },
  { id: "drop", label: "Rating drops", description: "When a location's 30-day average falls by 0.2 stars or more", on: true },
  { id: "waiting", label: "Drafts waiting too long", description: "When a draft has waited for approval for more than 24 hours", on: false },
  { id: "sync", label: "Google connection problems", description: "When we can't fetch reviews for a location", on: true },
];

export function AlertsView() {
  const { alerts, locations, setAlertRead, markAllAlertsRead, toast } = useDashboard();
  const [tab, setTab] = useState<"all" | "unread" | "critical">("all");
  const [rules, setRules] = useState(() => Object.fromEntries(RULES.map((r) => [r.id, r.on])));
  const unread = alerts.filter((a) => !a.read).length;
  const list = [...alerts]
    .sort((a, b) => a.hoursAgo - b.hoursAgo)
    .filter((a) => tab === "all" || (tab === "unread" ? !a.read : a.kind === "critical"));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alerts"
        description="Things that need attention across your locations, and the rules that create them."
        actions={
          unread > 0 && (
            <Button size="sm" icon="check" onClick={markAllAlertsRead}>
              Mark all as read
            </Button>
          )
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <Segmented
            label="Alert filter"
            value={tab}
            onChange={setTab}
            options={[
              { value: "all", label: "All", count: alerts.length },
              { value: "unread", label: "Unread", count: unread },
              { value: "critical", label: "Urgent", count: alerts.filter((a) => a.kind === "critical").length },
            ]}
          />
          {list.length === 0 ? (
            <Panel>
              <EmptyState icon="bell" title="Nothing here" body="No alerts match this filter." />
            </Panel>
          ) : (
            <ul className="space-y-3">
              {list.map((a) => {
                const k = KIND[a.kind];
                return (
                  <li key={a.id}>
                    <Panel className={cx("flex gap-4 p-4 sm:p-5", !a.read && "border-white/14")}>
                      <span className={cx("grid size-10 shrink-0 place-items-center rounded-2xl", k.ring)}>
                        <Icon name={k.icon} className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className={cx("text-[15px]", a.read ? "text-white/75" : "font-medium")}>{a.title}</h2>
                          {!a.read && <span aria-label="Unread" className="size-2 rounded-full bg-signal" />}
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-white/55">{a.body}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-white/40">
                          <Badge tone={k.tone}>{k.label}</Badge>
                          {a.locationId && <span>{locationName(locations, a.locationId)}</span>}
                          <span>· {relativeTime(NOW - a.hoursAgo * 3_600_000)}</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {a.href && (
                          <Link
                            href={a.href}
                            onClick={() => setAlertRead(a.id, true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3.5 text-sm font-medium transition hover:bg-white/10"
                          >
                            Open
                            <Icon name="arrow" className="size-4" />
                          </Link>
                        )}
                        <button type="button" onClick={() => setAlertRead(a.id, !a.read)} className="text-[13px] text-white/45 hover:text-white">
                          Mark as {a.read ? "unread" : "read"}
                        </button>
                      </div>
                    </Panel>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <Panel className="p-5 sm:p-6 xl:sticky xl:top-[92px]">
          <PanelHeader title="Alert rules" description="Shown here and in the bell menu" icon="sliders" />
          <div className="mt-6 space-y-5">
            {RULES.map((r) => (
              <Toggle
                key={r.id}
                checked={rules[r.id]}
                onChange={(v) => {
                  setRules((s) => ({ ...s, [r.id]: v }));
                  toast(`${r.label}: alerts ${v ? "on" : "off"}`, "info");
                }}
                label={r.label}
                description={r.description}
              />
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
