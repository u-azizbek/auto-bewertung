"use client";

import { useMemo } from "react";

import { ChartCard, ColumnChart, Legend, LineChart, SERIES } from "@/components/dashboard/charts";
import { locationName, useDashboard } from "@/components/dashboard/store";
import { Delta, PageHeader, Panel, PanelHeader, StatTile } from "@/components/dashboard/ui";
import { NOW, type DemoReview } from "@/lib/demo/data";
import { between, DAY, formatHours, formatNumber, monthly, pct, summarize } from "@/lib/demo/stats";

const SOURCE_SERIES = [
  { name: "AI draft, unchanged", color: SERIES[0] },
  { name: "AI draft, edited", color: SERIES[2] },
  { name: "Written by hand", color: SERIES[1] },
];
const MINUTES_SAVED_PER_AI_REPLY = 6;

function replyStats(list: DemoReview[]) {
  const replies = list.filter((r) => r.reply);
  const ai = replies.filter((r) => r.reply!.source === "ai").length;
  const edited = replies.filter((r) => r.reply!.source === "ai_edited").length;
  const hours = replies.map((r) => (r.reply!.at - r.createdAt) / 3_600_000).sort((a, b) => a - b);
  return {
    replies: replies.length,
    ai,
    edited,
    manual: replies.length - ai - edited,
    acceptance: pct(ai, ai + edited),
    median: hours.length ? hours[Math.floor(hours.length / 2)] : NaN,
    within24: pct(hours.filter((h) => h <= 24).length, hours.length),
  };
}

export function AnalyticsView() {
  const { reviews, allReviews, locations, locationId } = useDashboard();
  const cur = useMemo(() => replyStats(between(reviews, NOW - 30 * DAY, NOW + 1)), [reviews]);
  const prev = useMemo(() => replyStats(between(reviews, NOW - 60 * DAY, NOW - 30 * DAY)), [reviews]);
  const months = useMemo(() => monthly(reviews), [reviews]);
  const monthReplies = useMemo(() => months.map((m) => ({ label: m.label, ...replyStats(between(reviews, m.from, m.to)) })), [months, reviews]);
  const byLocation = useMemo(
    () =>
      locations.map((l, i) => {
        const list = allReviews.filter((r) => r.locationId === l.id);
        return {
          loc: l,
          color: SERIES[i % SERIES.length],
          monthly: monthly(list),
          s: summarize(between(list, NOW - 30 * DAY, NOW + 1)),
          r: replyStats(between(list, NOW - 30 * DAY, NOW + 1)),
        };
      }),
    [allReviews, locations],
  );
  const hoursSaved = ((cur.ai + cur.edited) * MINUTES_SAVED_PER_AI_REPLY) / 60;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Performance"
        highlight={locationName(locations, locationId)}
        description="How fast your team replies, how much the AI helps, and how each location compares."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Replies published, last 30 days" value={formatNumber(cur.replies)} icon="message" footer={<Delta value={pct(cur.replies - prev.replies, prev.replies)} suffix="%" digits={0} />}>
          <p className="text-[13px] text-white/45">
            {cur.ai + cur.edited} drafted by AI, {cur.manual} by hand
          </p>
        </StatTile>
        <StatTile label="Median response time" value={formatHours(cur.median).split(" ")[0]} unit={formatHours(cur.median).split(" ")[1]} icon="clock" tone="warning" footer={<Delta value={cur.median - prev.median} suffix=" h" goodWhenUp={false} />}>
          <p className="text-[13px] text-white/45">{cur.within24.toFixed(0)}% answered within 24 hours</p>
        </StatTile>
        <StatTile label="Drafts approved unchanged" value={cur.acceptance.toFixed(0)} unit="%" icon="sparkle" tone="good" footer={<Delta value={cur.acceptance - prev.acceptance} suffix=" pts" />}>
          <p className="text-[13px] text-white/45">The rest were edited before publishing</p>
        </StatTile>
        <StatTile label="Time saved, last 30 days" value={hoursSaved.toFixed(1)} unit="hours" icon="bolt" tone="signal" footer={<span className="text-[13px] text-white/40">Estimate: {MINUTES_SAVED_PER_AI_REPLY} min per AI-drafted reply</span>} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Average response time"
          description="Hours from review to reply, by month. AI drafts started in September."
          table={{ head: ["Month", "Average response time"], rows: months.map((m) => [m.label, formatHours(m.avgResponseHours)]) }}
        >
          <LineChart
            labels={months.map((m) => m.label)}
            series={[{ name: "Average response time", color: SERIES[0], values: months.map((m) => (Number.isFinite(m.avgResponseHours) ? m.avgResponseHours : null)) }]}
            format={(n) => `${n.toFixed(0)} h`}
            reference={{ value: 24, label: "Goal" }}
            area
          />
        </ChartCard>
        <ChartCard
          title="Who wrote the replies"
          description="Published replies per month, by how they were written"
          legend={<Legend series={SOURCE_SERIES} />}
          table={{ head: ["Month", "AI unchanged", "AI edited", "By hand"], rows: monthReplies.map((m) => [m.label, m.ai, m.edited, m.manual]) }}
        >
          <ColumnChart series={SOURCE_SERIES} data={monthReplies.map((m) => ({ label: m.label, values: [m.ai, m.edited, m.manual] }))} />
        </ChartCard>
      </div>

      <ChartCard
        title="Average rating by location"
        description="Monthly average of new reviews, 2026"
        legend={<Legend series={byLocation.map((b) => ({ name: b.loc.name, color: b.color }))} shape="line" />}
        table={{
          head: ["Month", ...byLocation.map((b) => b.loc.name)],
          rows: months.map((m, i) => [m.label, ...byLocation.map((b) => (b.monthly[i]?.count ? b.monthly[i].avgRating.toFixed(2) : "–"))]),
        }}
      >
        <LineChart
          labels={months.map((m) => m.label)}
          series={byLocation.map((b) => ({
            name: b.loc.name,
            color: b.color,
            values: b.monthly.map((m) => (m.count ? m.avgRating : null)),
          }))}
          domain={[3, 5]}
          format={(n) => n.toFixed(1)}
          height={280}
        />
      </ChartCard>

      <Panel className="p-5 sm:p-6">
        <PanelHeader title="Location comparison" description="Last 30 days" />
        <div className="dash-scroll mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-[13px] text-white/45">
              <tr>
                {["Location", "New reviews", "Average rating", "Response rate", "Median response", "Approved unchanged"].map((h, i) => (
                  <th key={h} scope="col" className={i ? "pb-3 text-right font-medium" : "pb-3 font-medium"}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {byLocation.map((b) => (
                <tr key={b.loc.id} className="border-t border-white/5">
                  <td className="py-3">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="h-0.5 w-3.5 rounded-full" style={{ background: b.color }} />
                      {b.loc.name}
                    </span>
                  </td>
                  <td className="py-3 text-right">{b.s.count}</td>
                  <td className="py-3 text-right">{b.s.avgRating.toFixed(2)}</td>
                  <td className="py-3 text-right">{b.s.responseRate.toFixed(0)}%</td>
                  <td className="py-3 text-right">{formatHours(b.r.median)}</td>
                  <td className="py-3 text-right">{b.r.ai + b.r.edited ? `${b.r.acceptance.toFixed(0)}%` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
