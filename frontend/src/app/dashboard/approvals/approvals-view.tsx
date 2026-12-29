"use client";

import { useEffect, useMemo, useState } from "react";

import { Icon, Stars } from "@/components/dashboard/icons";
import { RelativeTime } from "@/components/dashboard/relative-time";
import { CONFIDENCE } from "@/components/dashboard/review-bits";
import { ReviewCard } from "@/components/dashboard/review-card";
import { locationName, useApi, useDashboard } from "@/components/dashboard/store";
import { Avatar, Badge, Button, ButtonLink, cx, EmptyState, ErrorNote, LoadingBlocks, Modal, PageHeader, Panel } from "@/components/dashboard/ui";
import { toReview, type ReviewPage } from "@/lib/dashboard-api";

export function ApprovalsView() {
  const { locations, locationId, approveMany, orgId, scope, canPublish } = useDashboard();
  // Oldest first: the longest-waiting customer gets an answer first.
  const { data, error } = useApi<ReviewPage>(orgId ? `/reviews${scope({ tab: "drafted", sort: "oldest", limit: 100 })}` : null);
  const drafts = useMemo(() => (data?.items ?? []).map(toReview).filter((r) => r.draft), [data]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<"selected" | "high" | null>(null);

  // Keep a valid selection as drafts get approved: fall back to the first one.
  const current = drafts.find((d) => d.id === selectedId) ?? drafts[0];
  const index = current ? drafts.indexOf(current) : -1;
  const highConfidence = drafts.filter((d) => d.draft?.confidence === "high" && d.draft.flags.length === 0);
  const checkedDrafts = drafts.filter((d) => checked.has(d.id));

  // j / k (or arrow keys) move through the queue when focus isn't in a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("textarea, input, select, [role=radiogroup]") || e.metaKey || e.ctrlKey) return;
      const step = e.key === "j" || e.key === "ArrowDown" ? 1 : e.key === "k" || e.key === "ArrowUp" ? -1 : 0;
      if (!step || index < 0) return;
      e.preventDefault();
      const next = drafts[Math.min(Math.max(index + step, 0), drafts.length - 1)];
      setSelectedId(next.id);
      document.getElementById(`queue-${next.id}`)?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drafts, index]);

  const bulkApprove = async (list: typeof drafts) => {
    setConfirm(null);
    if (await approveMany(list.map((d) => d.draft!.id))) setChecked(new Set());
  };
  const toApprove = confirm === "selected" ? checkedDrafts : highConfidence;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pending approvals"
        highlight={locationName(locations, locationId)}
        description="AI drafts waiting for a person to approve. Nothing is published until you do."
        actions={
          canPublish &&
          highConfidence.length > 0 && (
            <Button variant="primary" size="sm" icon="check" onClick={() => setConfirm("high")}>
              Approve all high-confidence ({highConfidence.length})
            </Button>
          )
        }
      />

      {!data ? (
        error ? <ErrorNote message={error} /> : <LoadingBlocks tiles={0} rows={2} />
      ) : drafts.length === 0 ? (
        <Panel>
          <EmptyState
            icon="check"
            title="No drafts waiting"
            body="Every AI draft has been reviewed. New drafts appear here as reviews come in."
            action={
              <ButtonLink href="/dashboard/inbox" variant="secondary">
                Go to the inbox
              </ButtonLink>
            }
          />
        </Panel>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
          <Panel className="overflow-hidden xl:sticky xl:top-[92px]">
            <div className="flex items-center justify-between gap-2 border-b border-ink/6 px-4 py-3">
              <label className="flex items-center gap-2.5 text-sm text-ink/70">
                <input
                  type="checkbox"
                  className="size-4 accent-brand"
                  checked={checkedDrafts.length === drafts.length}
                  ref={(el) => {
                    if (el) el.indeterminate = checkedDrafts.length > 0 && checkedDrafts.length < drafts.length;
                  }}
                  onChange={(e) => setChecked(e.target.checked ? new Set(drafts.map((d) => d.id)) : new Set())}
                />
                {checkedDrafts.length ? `${checkedDrafts.length} selected` : `${drafts.length} waiting`}
              </label>
              {canPublish && checkedDrafts.length > 0 ? (
                <Button size="sm" variant="brand" icon="check" onClick={() => setConfirm("selected")}>
                  Approve selected
                </Button>
              ) : (
                <span className="hidden text-[12px] text-ink/35 sm:inline">
                  <kbd className="rounded border border-ink/15 px-1">J</kbd> <kbd className="rounded border border-ink/15 px-1">K</kbd> to move
                </span>
              )}
            </div>
            <ul className="dash-scroll max-h-[calc(100dvh-220px)] overflow-y-auto p-2">
              {drafts.map((d) => {
                const active = d.id === current?.id;
                const conf = CONFIDENCE[d.draft!.confidence];
                return (
                  <li key={d.id} id={`queue-${d.id}`} className={cx("flex items-start gap-2 rounded-2xl p-2 transition", active ? "bg-brand/10 ring-1 ring-brand/30" : "hover:bg-ink/4")}>
                    <input
                      type="checkbox"
                      aria-label={`Select review by ${d.author}`}
                      className="mt-3 ml-1 size-4 shrink-0 accent-brand"
                      checked={checked.has(d.id)}
                      onChange={(e) =>
                        setChecked((s) => {
                          const next = new Set(s);
                          if (e.target.checked) next.add(d.id);
                          else next.delete(d.id);
                          return next;
                        })
                      }
                    />
                    <button type="button" onClick={() => setSelectedId(d.id)} aria-current={active} className="flex min-w-0 flex-1 gap-3 rounded-xl p-1 text-left focus-visible:outline-2 focus-visible:outline-brand">
                      <Avatar name={d.author} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{d.author}</span>
                          <Stars value={d.rating} className="size-3" />
                        </span>
                        <span className="block truncate text-[12px] text-ink/45">
                          {locationName(locations, d.locationId)} · <RelativeTime at={d.createdAt} />
                        </span>
                        <span className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink/65">{d.translation ?? d.text}</span>
                        <span className="mt-1.5 flex gap-1.5">
                          <Badge tone={conf.tone}>{conf.label.replace(" confidence", "")}</Badge>
                          {d.draft!.flags.length > 0 && (
                            <Badge tone="warning" icon="alert">
                              {d.draft!.flags.length} flag
                            </Badge>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>

          {current && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm text-ink/50">
                <span>
                  Draft {index + 1} of {drafts.length}
                </span>
                <span className="flex gap-1">
                  <Button variant="ghost" size="icon" icon="chevronLeft" aria-label="Previous draft" disabled={index <= 0} onClick={() => setSelectedId(drafts[index - 1].id)} className="size-9" />
                  <Button variant="ghost" size="icon" icon="chevronRight" aria-label="Next draft" disabled={index >= drafts.length - 1} onClick={() => setSelectedId(drafts[index + 1].id)} className="size-9" />
                </span>
              </div>
              <ReviewCard key={current.id} review={current} stacked />
              <p className="flex items-start gap-2 px-1 text-[13px] leading-relaxed text-ink/45">
                <Icon name="shield" className="mt-0.5 size-4 shrink-0" />
                Before publishing, the draft was checked for promises of money, contact details you didn&apos;t provide, and personal
                data. Drafts that fail those checks never reach this list.
              </p>
            </div>
          )}
        </div>
      )}

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={`Publish ${toApprove.length} ${toApprove.length === 1 ? "reply" : "replies"}?`}
        description={
          confirm === "high"
            ? "Every high-confidence draft without warnings will be published to Google as it is."
            : "The selected drafts will be published to Google as they are."
        }
        footer={
          <>
            <Button onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant="primary" icon="check" onClick={() => bulkApprove(toApprove)}>
              Publish {toApprove.length}
            </Button>
          </>
        }
      >
        <ul className="dash-scroll max-h-64 space-y-2 overflow-y-auto">
          {toApprove.map((d) => (
            <li key={d.id} className="well flex items-center gap-3 rounded-2xl px-3 py-2 text-sm">
              <Avatar name={d.author} size="sm" />
              <span className="min-w-0 flex-1 truncate">{d.draft!.text.split("\n")[0]}</span>
              <Stars value={d.rating} className="size-3" />
            </li>
          ))}
        </ul>
      </Modal>
    </div>
  );
}
