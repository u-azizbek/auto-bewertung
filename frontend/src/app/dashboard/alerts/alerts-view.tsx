"use client";

import Link from "next/link";
import { useState } from "react";

import { Icon } from "@/components/dashboard/icons";
import { RelativeTime } from "@/components/dashboard/relative-time";
import { locationName, useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, EmptyState, PageHeader, Panel, PanelHeader, Segmented, Toggle, type BadgeTone } from "@/components/dashboard/ui";
import type { AlertKind, AlertRules } from "@/lib/dashboard-api";

const KIND: Record<AlertKind, { label: string; tone: BadgeTone; icon: "alert" | "info" | "check"; ring: string }> = {
  critical: { label: "Urgent", tone: "critical", icon: "alert", ring: "bg-error/12 text-error" },
  warning: { label: "Warning", tone: "warning", icon: "alert", ring: "bg-warning/12 text-warning" },
  info: { label: "Info", tone: "info", icon: "info", ring: "bg-brand/12 text-brand" },
  good: { label: "Good news", tone: "good", icon: "check", ring: "bg-success/12 text-success" },
};

const RULES: { id: keyof AlertRules; label: string; description: string }[] = [
  { id: "low_rating", label: "1–2 star reviews", description: "As soon as a low rating comes in" },
  { id: "needs_person", label: "Reviews that need a person", description: "Legal language, threats or attempts to steer the AI" },
  { id: "rating_drop", label: "Rating drops", description: "When a location's 30-day average falls by 0.2 stars or more" },
  { id: "drafts_waiting", label: "Drafts waiting too long", description: "When drafts have waited for approval for more than 24 hours" },
  { id: "sync_problems", label: "Google connection problems", description: "When we can't fetch reviews for a location" },
];

export function AlertsView() {
  const { alerts, locations, setAlertRead, markAllAlertsRead, org, saveAlertRules, canPublish } = useDashboard();
  const [tab, setTab] = useState<"all" | "unread" | "critical">("all");
  const [busy, setBusy] = useState<keyof AlertRules | null>(null);
  const unread = alerts.filter((a) => !a.read).length;
  const list = alerts.filter((a) => tab === "all" || (tab === "unread" ? !a.read : a.kind === "critical"));
  const rules = org?.alert_rules;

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
              <EmptyState
                icon="bell"
                title={alerts.length ? "Nothing here" : "No alerts yet"}
                body={alerts.length ? "No alerts match this filter." : "We'll let you know about low ratings, rating drops and reviews that need a person."}
              />
            </Panel>
          ) : (
            <ul className="space-y-3">
              {list.map((a) => {
                const k = KIND[a.kind];
                return (
                  <li key={a.id}>
                    <Panel className={cx("flex gap-4 p-4 sm:p-5", !a.read && "border-ink/14")}>
                      <span className={cx("grid size-10 shrink-0 place-items-center rounded-2xl", k.ring)}>
                        <Icon name={k.icon} className="size-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className={cx("text-[15px]", a.read ? "text-ink/75" : "font-medium")}>{a.title}</h2>
                          {!a.read && <span aria-label="Unread" className="size-2 rounded-full bg-action" />}
                        </div>
                        <p className="mt-1 text-sm leading-relaxed text-ink/55">{a.body}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-ink/40">
                          <Badge tone={k.tone}>{k.label}</Badge>
                          {a.location_id && <span>{locationName(locations, a.location_id)} ·</span>}
                          <RelativeTime at={a.created_at} />
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        {a.href && (
                          <Link
                            href={a.href}
                            onClick={() => setAlertRead(a.id, true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/10 bg-ink/[0.06] px-3.5 text-sm font-medium transition hover:bg-ink/10"
                          >
                            Open
                            <Icon name="arrow" className="size-4" />
                          </Link>
                        )}
                        <button type="button" onClick={() => setAlertRead(a.id, !a.read)} className="text-[13px] text-ink/45 hover:text-ink">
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
          <PanelHeader title="Alert rules" description="Shown here and in the bell menu. Saved for everyone in your team." icon="sliders" />
          <div className="mt-6 space-y-5">
            {rules &&
              RULES.map((r) => (
                <Toggle
                  key={r.id}
                  checked={rules[r.id]}
                  disabled={!canPublish || busy !== null}
                  onChange={async (v) => {
                    setBusy(r.id);
                    await saveAlertRules({ ...rules, [r.id]: v });
                    setBusy(null);
                  }}
                  label={r.label}
                  description={r.description}
                />
              ))}
            {!canPublish && <p className="text-[13px] text-ink/45">Only owners and managers can change alert rules.</p>}
          </div>
        </Panel>
      </div>
    </div>
  );
}
