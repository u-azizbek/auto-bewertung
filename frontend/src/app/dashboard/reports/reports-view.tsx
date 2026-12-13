"use client";

import { useMemo, useState } from "react";

import { Icon } from "@/components/dashboard/icons";
import { locationName, useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, IconBadge, INPUT, Modal, PageHeader, Panel, PanelHeader, Toggle } from "@/components/dashboard/ui";
import { NOW, type DemoReview } from "@/lib/demo/data";
import { between, downloadCsv, formatDate, formatHours, monthly, pct, phraseCounts, summarize, type Bucket } from "@/lib/demo/stats";

interface MonthReport {
  bucket: Bucket;
  reviews: DemoReview[];
  s: ReturnType<typeof summarize>;
  praise?: string;
  complaint?: string;
  inProgress: boolean;
}

export function ReportsView() {
  const { reviews, locations, locationId, me, toast } = useDashboard();
  const reports = useMemo<MonthReport[]>(
    () =>
      monthly(reviews, 6)
        .reverse()
        .map((bucket) => {
          const list = between(reviews, bucket.from, bucket.to);
          return {
            bucket,
            reviews: list,
            s: summarize(list),
            praise: phraseCounts(list, "praise")[0]?.phrase,
            complaint: phraseCounts(list, "complaints")[0]?.phrase,
            inProgress: bucket.to > NOW,
          };
        }),
    [reviews],
  );
  const [preview, setPreview] = useState<MonthReport | null>(null);
  const [weekly, setWeekly] = useState(true);
  const [monthlyOn, setMonthlyOn] = useState(true);
  const [negativeNow, setNegativeNow] = useState(false);
  const [recipients, setRecipients] = useState<string[]>(["jana.wolff@demo-baeckerei.de"]);
  const [draft, setDraft] = useState("");
  const scope = locationName(locations, locationId);
  const myEmail = me?.email;
  const allRecipients = myEmail && !recipients.includes(myEmail) ? [myEmail, ...recipients] : recipients;

  const exportMonth = (r: MonthReport) =>
    downloadCsv(`report-${r.bucket.label.toLowerCase()}-2026.csv`, [
      ["Date", "Location", "Stars", "Review", "Status", "Reply"],
      ...r.reviews.map((x) => [formatDate(x.createdAt, true), locationName(locations, x.locationId), x.rating, x.text, x.status, x.reply?.text ?? ""]),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        highlight={scope}
        description="Monthly summaries to share with your team, and reports we email on a schedule."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {reports.map((r) => (
          <Panel key={r.bucket.label} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <IconBadge name="report" tone={r.inProgress ? "signal" : "sky"} />
                <div>
                  <h2 className="font-medium">{r.bucket.label} 2026</h2>
                  <p className="text-[13px] text-white/45">{scope}</p>
                </div>
              </div>
              {r.inProgress ? <Badge tone="signal">In progress</Badge> : <Badge tone="neutral">Final</Badge>}
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-3">
              {[
                ["Reviews", String(r.s.count)],
                ["Average rating", r.s.count ? `${r.s.avgRating.toFixed(2)} ★` : "–"],
                ["Response rate", `${r.s.responseRate.toFixed(0)}%`],
                ["Positive", `${pct(r.s.sentiment.positive, r.s.count).toFixed(0)}%`],
              ].map(([k, v]) => (
                <div key={k} className="well rounded-2xl px-3 py-2.5">
                  <dt className="text-[12px] text-white/45">{k}</dt>
                  <dd className="mt-0.5 text-lg font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <ul className="mt-4 space-y-1.5 text-sm">
              {r.praise && (
                <li className="flex items-center gap-2 text-white/70">
                  <Icon name="thumbUp" className="size-4 text-sky" />
                  Most praised: {r.praise}
                </li>
              )}
              {r.complaint && (
                <li className="flex items-center gap-2 text-white/70">
                  <Icon name="thumbDown" className="size-4 text-red-300" />
                  Top issue: {r.complaint}
                </li>
              )}
            </ul>
            <div className="mt-auto flex gap-2 pt-5">
              <Button size="sm" icon="eye" onClick={() => setPreview(r)} className="flex-1">
                Preview
              </Button>
              <Button size="sm" variant="ghost" icon="download" onClick={() => exportMonth(r)}>
                CSV
              </Button>
            </div>
          </Panel>
        ))}
      </div>

      <Panel className="p-5 sm:p-6">
        <PanelHeader title="Scheduled reports" description="Sent by email to the people below" icon="mail" />
        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <div className="space-y-5">
            <Toggle checked={weekly} onChange={setWeekly} label="Weekly digest" description="Every Monday at 08:00: new reviews, replies and open items." />
            <Toggle checked={monthlyOn} onChange={setMonthlyOn} label="Monthly report" description="On the 1st of each month: the full summary for the month before." />
            <Toggle checked={negativeNow} onChange={setNegativeNow} label="Instant email for 1–2 star reviews" description="So a manager can respond the same day." />
          </div>
          <div>
            <p className="text-[15px] font-medium text-white/90">Recipients</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {allRecipients.map((email) => (
                <li key={email} className="well flex items-center gap-2 rounded-full py-1 pr-1.5 pl-3 text-sm">
                  {email}
                  {email === myEmail ? (
                    <span className="px-1.5 text-[12px] text-white/40">you</span>
                  ) : (
                    <button type="button" aria-label={`Remove ${email}`} onClick={() => setRecipients((l) => l.filter((x) => x !== email))} className="grid size-6 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white">
                      <Icon name="x" className="size-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <form
              className="mt-3 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const email = draft.trim().toLowerCase();
                if (!email || allRecipients.includes(email)) return;
                setRecipients((l) => [...l, email]);
                setDraft("");
              }}
            >
              <input type="email" required value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="name@company.com" aria-label="Add recipient" className={cx(INPUT, "h-10 rounded-full text-sm")} />
              <Button type="submit" size="sm" icon="plus" className="h-10">
                Add
              </Button>
            </form>
            <div className="mt-6 flex justify-end">
              <Button variant="primary" size="sm" icon="check" onClick={() => toast("Report schedule saved")}>
                Save schedule
              </Button>
            </div>
          </div>
        </div>
      </Panel>

      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title={preview ? `${preview.bucket.label} 2026 report` : ""}
        description={scope}
        footer={
          <>
            <Button onClick={() => setPreview(null)}>Close</Button>
            {preview && (
              <Button variant="sky" icon="download" onClick={() => exportMonth(preview)}>
                Download CSV
              </Button>
            )}
          </>
        }
      >
        {preview && (
          <div className="space-y-4 text-[15px] leading-relaxed text-white/75">
            <p>
              {scope} received <strong className="text-white">{preview.s.count} reviews</strong> in {preview.bucket.label}
              {preview.inProgress ? " so far" : ""}, with an average of <strong className="text-white">{preview.s.avgRating.toFixed(2)} stars</strong>.{" "}
              {pct(preview.s.sentiment.positive, preview.s.count).toFixed(0)}% were positive and {preview.s.sentiment.negative} were negative.
            </p>
            <p>
              The team replied to {preview.s.replied} of them ({preview.s.responseRate.toFixed(0)}%), on average{" "}
              {formatHours(preview.s.avgResponseHours)} after the review was posted.
            </p>
            {(preview.praise || preview.complaint) && (
              <p>
                {preview.praise && <>Customers praised “{preview.praise}” most often. </>}
                {preview.complaint && <>The most common issue was “{preview.complaint}”.</>}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
