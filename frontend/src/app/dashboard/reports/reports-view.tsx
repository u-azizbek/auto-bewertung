"use client";

import { useState } from "react";

import { Icon } from "@/components/dashboard/icons";
import { locationName, useApi, useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, ErrorNote, IconBadge, INPUT, LoadingBlocks, Modal, PageHeader, Panel, PanelHeader, Toggle } from "@/components/dashboard/ui";
import type { MonthReport } from "@/lib/dashboard-api";
import { download, formatHours, formatMonth, pct } from "@/lib/format";

export function ReportsView() {
  const { locations, locationId, orgId, scope } = useDashboard();
  const { data, error } = useApi<{ items: MonthReport[] }>(orgId ? `/dashboard/reports${scope()}` : null);
  const [preview, setPreview] = useState<MonthReport | null>(null);
  const where = locationName(locations, locationId);

  const exportMonth = (r: MonthReport) => {
    const d = new Date(r.start);
    download(`/api/v1/dashboard/reports/${d.getFullYear()}/${d.getMonth() + 1}.csv${scope()}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Reports" highlight={where} description="Monthly summaries to share with your team, and reports we email on a schedule." />

      {!data ? (
        error ? <ErrorNote message={error} /> : <LoadingBlocks tiles={0} rows={1} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.items.map((r) => (
            <Panel key={r.start} className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <IconBadge name="report" tone={r.in_progress ? "action" : "brand"} />
                  <div>
                    <h2 className="font-medium">{formatMonth(r.start, true)}</h2>
                    <p className="text-[13px] text-ink/45">{where}</p>
                  </div>
                </div>
                {r.in_progress ? <Badge tone="action">In progress</Badge> : <Badge tone="neutral">Final</Badge>}
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-3">
                {[
                  ["Reviews", String(r.count)],
                  ["Average rating", r.avg_rating != null ? `${r.avg_rating.toFixed(2)} ★` : "–"],
                  ["Response rate", r.count ? `${r.response_rate.toFixed(0)}%` : "–"],
                  ["Positive", r.count ? `${pct(r.sentiment.positive, r.count).toFixed(0)}%` : "–"],
                ].map(([k, v]) => (
                  <div key={k} className="well rounded-2xl px-3 py-2.5">
                    <dt className="text-[12px] text-ink/45">{k}</dt>
                    <dd className="mt-0.5 text-lg font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              <ul className="mt-4 space-y-1.5 text-sm">
                {r.top_praise && (
                  <li className="flex items-center gap-2 text-ink/70">
                    <Icon name="thumbUp" className="size-4 text-brand" />
                    Most praised: {r.top_praise}
                  </li>
                )}
                {r.top_complaint && (
                  <li className="flex items-center gap-2 text-ink/70">
                    <Icon name="thumbDown" className="size-4 text-error" />
                    Top issue: {r.top_complaint}
                  </li>
                )}
              </ul>
              <div className="mt-auto flex gap-2 pt-5">
                <Button size="sm" icon="eye" onClick={() => setPreview(r)} className="flex-1">
                  Preview
                </Button>
                <Button size="sm" variant="ghost" icon="download" onClick={() => exportMonth(r)} disabled={!r.count}>
                  CSV
                </Button>
              </div>
            </Panel>
          ))}
        </div>
      )}

      <ScheduledReports />

      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title={preview ? `${formatMonth(preview.start, true)} report` : ""}
        description={where}
        footer={
          <>
            <Button onClick={() => setPreview(null)}>Close</Button>
            {preview && (
              <Button variant="brand" icon="download" onClick={() => exportMonth(preview)} disabled={!preview.count}>
                Download CSV
              </Button>
            )}
          </>
        }
      >
        {preview && (
          <div className="space-y-4 text-[15px] leading-relaxed text-ink/75">
            {preview.count === 0 ? (
              <p>No reviews came in during {formatMonth(preview.start, true)}.</p>
            ) : (
              <>
                <p>
                  {where} received <strong className="text-ink">{preview.count} reviews</strong> in {formatMonth(preview.start)}
                  {preview.in_progress ? " so far" : ""}, with an average of{" "}
                  <strong className="text-ink">{preview.avg_rating?.toFixed(2)} stars</strong>.{" "}
                  {pct(preview.sentiment.positive, preview.count).toFixed(0)}% were positive and {preview.sentiment.negative} were negative.
                </p>
                <p>
                  The team replied to {preview.replied} of them ({preview.response_rate.toFixed(0)}%)
                  {preview.replied > 0 && <>, typically {formatHours(preview.median_response_hours)} after the review was posted</>}.
                </p>
                {(preview.top_praise || preview.top_complaint) && (
                  <p>
                    {preview.top_praise && <>Customers praised “{preview.top_praise}” most often. </>}
                    {preview.top_complaint && <>The most common issue was “{preview.top_complaint}”.</>}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function ScheduledReports() {
  const { me, updateMe } = useDashboard();
  const saved = me?.notifications;
  const [draft, setDraft] = useState<NonNullable<typeof saved> | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  if (!saved) return null;
  const value = draft ?? saved;
  const set = (patch: Partial<typeof value>) => setDraft({ ...value, ...patch });
  const recipients = value.report_recipients;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(saved);

  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeader title="Scheduled reports" description="Sent by email to you and the people below" icon="mail" />
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="space-y-5">
          <Toggle checked={value.weekly_summary} onChange={(v) => set({ weekly_summary: v })} label="Weekly digest" description="Every Monday at 08:00: new reviews, replies and open items." />
          <Toggle checked={value.monthly_report} onChange={(v) => set({ monthly_report: v })} label="Monthly report" description="On the 1st of each month: the full summary for the month before." />
          <Toggle checked={value.instant_negative} onChange={(v) => set({ instant_negative: v })} label="Instant email for 1–2 star reviews" description="So a manager can respond the same day." />
          <p className="flex items-start gap-2 text-[13px] leading-relaxed text-ink/45">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            Your choices are saved now. Emails start going out once an email provider is connected.
          </p>
        </div>
        <div>
          <p className="text-[15px] font-medium text-ink/90">Recipients</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li className="well flex items-center gap-2 rounded-full py-1 pr-3 pl-3 text-sm">
              {me?.email}
              <span className="text-[12px] text-ink/40">you</span>
            </li>
            {recipients.map((r) => (
              <li key={r} className="well flex items-center gap-2 rounded-full py-1 pr-1.5 pl-3 text-sm">
                {r}
                <button
                  type="button"
                  aria-label={`Remove ${r}`}
                  onClick={() => set({ report_recipients: recipients.filter((x) => x !== r) })}
                  className="grid size-6 place-items-center rounded-full text-ink/45 hover:bg-ink/10 hover:text-ink"
                >
                  <Icon name="x" className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const next = email.trim().toLowerCase();
              if (!next || next === me?.email || recipients.includes(next) || recipients.length >= 20) return;
              set({ report_recipients: [...recipients, next] });
              setEmail("");
            }}
          >
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" aria-label="Add recipient" className={cx(INPUT, "h-10 rounded-full text-sm")} />
            <Button type="submit" size="sm" icon="plus" className="h-10">
              Add
            </Button>
          </form>
          <div className="mt-6 flex justify-end gap-2">
            {dirty && (
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                Discard
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              icon="check"
              disabled={!dirty || busy}
              onClick={async () => {
                setBusy(true);
                if (await updateMe({ notifications: value })) setDraft(null);
                setBusy(false);
              }}
            >
              Save schedule
            </Button>
          </div>
        </div>
      </div>
    </Panel>
  );
}
