"use client";

import { useMemo } from "react";

import { ACCENT, ChartCard, ColumnChart, Legend, LineChart, SERIES } from "@/components/dashboard/charts";
import { locationName, useApi, useDashboard } from "@/components/dashboard/store";
import { Delta, ErrorNote, LoadingBlocks, num, PageHeader, Panel, PanelHeader, StatTile } from "@/components/dashboard/ui";
import type { Analytics, Summary } from "@/lib/dashboard-api";
import { bucketLabel, formatHours, formatNumber, pct } from "@/lib/format";

const SOURCE_SERIES = [
  { name: "AI draft, unchanged", color: SERIES[0] },
  { name: "AI draft, edited", color: SERIES[2] },
  { name: "Written by hand", color: SERIES[1] },
];
const MINUTES_SAVED_PER_AI_REPLY = 6;

const aiReplies = (s: Summary) => s.sources.ai + s.sources.ai_edited;
const acceptance = (s: Summary) => pct(s.sources.ai, aiReplies(s));

export function AnalyticsView() {
  const { locations, locationId, orgId, scope } = useDashboard();
  const { data, error } = useApi<Analytics>(orgId ? `/dashboard/analytics${scope()}` : null);
  const months = useMemo(
    () => (data ? data.months.items.map((m) => ({ ...m, label: bucketLabel(m.start, "month") })) : []),
    [data],
  );

  const header = (
    <PageHeader
      title="Performance"
      highlight={locationName(locations, locationId)}
      description="How fast your team replies, how much the AI helps, and how each location compares."
    />
  );
  if (!data) return <div className="space-y-6">{header}{error ? <ErrorNote message={error} /> : <LoadingBlocks />}</div>;

  const ratings = data.locations.flatMap((l) => l.monthly_rating.filter((v): v is number => v != null));
  // 3–5 gives ticks at whole and half stars; fall back to the full 1–5 scale if a month dips below 3.
  const ratingFloor = Math.min(...ratings, 3) >= 3 ? 3 : 1;
  const cur = data.current;
  const prev = data.previous;
  const hoursSaved = (aiReplies(cur) * MINUTES_SAVED_PER_AI_REPLY) / 60;

  return (
    <div className="space-y-6">
      {header}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Replies published, last 30 days"
          value={formatNumber(cur.replied)}
          icon="message"
          footer={<Delta value={pct(cur.replied - prev.replied, prev.replied)} suffix="%" digits={0} />}
        >
          <p className="text-[13px] text-ink/45">
            {aiReplies(cur)} drafted by AI, {cur.sources.manual} by hand
          </p>
        </StatTile>
        <StatTile
          label="Median response time"
          value={formatHours(cur.median_response_hours).split(" ")[0]}
          unit={formatHours(cur.median_response_hours).split(" ")[1]}
          icon="clock"
          tone="warning"
          footer={<Delta value={num(cur.median_response_hours) - num(prev.median_response_hours)} suffix=" h" goodWhenUp={false} />}
        >
          <p className="text-[13px] text-ink/45">{cur.within_24h.toFixed(0)}% answered within 24 hours</p>
        </StatTile>
        <StatTile
          label="Drafts approved unchanged"
          value={aiReplies(cur) ? acceptance(cur).toFixed(0) : "–"}
          unit={aiReplies(cur) ? "%" : undefined}
          icon="sparkle"
          tone="good"
          footer={
            aiReplies(cur) && aiReplies(prev) ? (
              <Delta value={acceptance(cur) - acceptance(prev)} suffix=" pts" />
            ) : (
              <span className="text-[13px] text-ink/40">No AI replies to compare yet</span>
            )
          }
        >
          <p className="text-[13px] text-ink/45">The rest were edited before publishing</p>
        </StatTile>
        <StatTile
          label="Time saved, last 30 days"
          value={hoursSaved.toFixed(1)}
          unit="hours"
          icon="bolt"
          tone="action"
          footer={<span className="text-[13px] text-ink/40">Estimate: {MINUTES_SAVED_PER_AI_REPLY} min per AI-drafted reply</span>}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Median response time"
          description="Time from review to reply, for reviews of each month"
          table={{ head: ["Month", "Median response time", "Replies"], rows: months.map((m) => [m.label, formatHours(m.median_response_hours), m.replied]) }}
        >
          <LineChart
            labels={months.map((m) => m.label)}
            series={[{ name: "Median response time", color: SERIES[0], values: months.map((m) => m.median_response_hours) }]}
            format={(n) => formatHours(n)}
            reference={{ value: 24, label: "24 h goal" }}
            area
          />
        </ChartCard>
        <ChartCard
          title="Who wrote the replies"
          description="Replies to each month's reviews, by how they were written"
          legend={<Legend series={SOURCE_SERIES} />}
          table={{
            head: ["Month", "AI unchanged", "AI edited", "By hand"],
            rows: months.map((m) => [m.label, m.sources.ai, m.sources.ai_edited, m.sources.manual]),
          }}
        >
          <ColumnChart
            series={SOURCE_SERIES}
            data={months.map((m) => ({ label: m.label, values: [m.sources.ai, m.sources.ai_edited, m.sources.manual] }))}
          />
        </ChartCard>
      </div>

      <Panel className="p-5 sm:p-6">
        <PanelHeader title="Average rating by location" description="Monthly average of new reviews, last 12 months" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.locations.map((loc) => (
            <div key={loc.id} className="well rounded-2xl p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className="truncate text-sm font-medium">{loc.name}</p>
                <p className="shrink-0 text-[13px] text-ink/45 tabular-nums">
                  {loc.last_30_days.avg_rating != null ? `${loc.last_30_days.avg_rating.toFixed(2)} ★ last 30 days` : "No reviews in 30 days"}
                </p>
              </div>
              <LineChart
                labels={months.map((m) => m.label)}
                series={[{ name: loc.name, color: ACCENT, values: loc.monthly_rating }]}
                domain={[ratingFloor, 5]}
                format={(n) => n.toFixed(ratingFloor === 3 ? 1 : 0)}
                height={150}
              />
            </div>
          ))}
        </div>
      </Panel>

      <Panel className="p-5 sm:p-6">
        <PanelHeader title="Location comparison" description="Last 30 days" />
        <div className="dash-scroll mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-[13px] text-ink/45">
              <tr>
                {["Location", "New reviews", "Average rating", "Response rate", "Median response", "Approved unchanged"].map((h, i) => (
                  <th key={h} scope="col" className={i ? "pb-3 text-right font-medium" : "pb-3 font-medium"}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.locations.map((loc) => {
                const s = loc.last_30_days;
                return (
                  <tr key={loc.id} className="border-t border-ink/5">
                    <td className="py-3">
                      <span className="block font-medium">{loc.name}</span>
                      <span className="text-[12px] text-ink/45">{loc.city}</span>
                    </td>
                    <td className="py-3 text-right">{s.count}</td>
                    <td className="py-3 text-right">{s.avg_rating != null ? s.avg_rating.toFixed(2) : "–"}</td>
                    <td className="py-3 text-right">{s.count ? `${s.response_rate.toFixed(0)}%` : "–"}</td>
                    <td className="py-3 text-right">{formatHours(s.median_response_hours)}</td>
                    <td className="py-3 text-right">{aiReplies(s) ? `${acceptance(s).toFixed(0)}%` : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
