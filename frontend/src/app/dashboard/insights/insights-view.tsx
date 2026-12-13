"use client";

import { useMemo, useState } from "react";

import { BarList, ChartCard, LineChart, SENTIMENT_COLOR, Sparkline } from "@/components/dashboard/charts";
import { Icon } from "@/components/dashboard/icons";
import { locationName, useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, PageHeader, Panel, PanelHeader, Segmented, type BadgeTone } from "@/components/dashboard/ui";
import { NOW } from "@/lib/demo/data";
import {
  between,
  DAY,
  downloadCsv,
  monthly,
  pct,
  phraseCounts,
  RANGES,
  rangeDays,
  summarize,
  topicStats,
  type RangeKey,
} from "@/lib/demo/stats";

function verdict(share: number): { label: string; tone: BadgeTone } {
  if (share >= 90) return { label: "Excellent", tone: "good" };
  if (share >= 75) return { label: "Good", tone: "info" };
  if (share >= 55) return { label: "Watch", tone: "warning" };
  return { label: "Needs attention", tone: "critical" };
}

export function InsightsView() {
  const { reviews, locations, locationId } = useDashboard();
  const [range, setRange] = useState<RangeKey>("90d");
  const days = rangeDays(range);
  const inRange = useMemo(() => between(reviews, NOW - days * DAY, NOW + 1), [reviews, days]);
  const praise = useMemo(() => phraseCounts(inRange, "praise").slice(0, 10), [inRange]);
  const complaints = useMemo(() => phraseCounts(inRange, "complaints").slice(0, 10), [inRange]);
  const topics = useMemo(() => topicStats(reviews, days), [reviews, days]);
  const months = useMemo(() => monthly(reviews), [reviews]);
  const languages = summarizeLanguages(inRange);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer sentiment"
        highlight={locationName(locations, locationId)}
        description="What customers praise and criticise, in their own words, and how each topic is trending."
        actions={
          <Segmented
            label="Date range"
            value={range}
            onChange={setRange}
            options={RANGES.filter((r) => r.key !== "7d").map((r) => ({ value: r.key, label: r.label.replace("Last ", "") }))}
          />
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <PhrasePanel
          title="What customers love"
          description="Phrases from 4–5 star reviews"
          icon="thumbUp"
          rows={praise}
          color={SENTIMENT_COLOR.positive}
          filename="praise.csv"
        />
        <PhrasePanel
          title="What needs improvement"
          description="Complaints customers raised"
          icon="thumbDown"
          rows={complaints}
          color={SENTIMENT_COLOR.negative}
          filename="complaints.csv"
          negative
        />
      </div>

      <Panel className="p-5 sm:p-6">
        <PanelHeader
          title="Sentiment by topic"
          description="Each review is tagged with the topics it mentions. Trend compares with the previous period of the same length."
          action={
            <Button
              size="sm"
              icon="download"
              onClick={() =>
                downloadCsv("topics.csv", [
                  ["Topic", "Mentions", "Positive", "Neutral", "Negative", "Positive %", "Trend (pts)"],
                  ...topics.map((t) => [t.topic, t.mentions, t.positive, t.neutral, t.negative, t.positiveShare.toFixed(0), t.trend.toFixed(1)]),
                ])
              }
            >
              Export
            </Button>
          }
        />
        <div className="dash-scroll mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-[13px] text-white/45">
              <tr>
                <th scope="col" className="pb-3 font-medium">Topic</th>
                <th scope="col" className="pb-3 text-right font-medium">Mentions</th>
                <th scope="col" className="w-[28%] pb-3 pl-6 font-medium">Positive · neutral · negative</th>
                <th scope="col" className="pb-3 text-right font-medium">Positive</th>
                <th scope="col" className="pb-3 text-right font-medium">Trend</th>
                <th scope="col" className="w-32 pb-3 pl-6 font-medium">Mentions, 13 weeks</th>
                <th scope="col" className="pb-3 text-right font-medium">Insight</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {topics.map((t) => {
                const v = verdict(t.positiveShare);
                return (
                  <tr key={t.topic} className="border-t border-white/5">
                    <td className="py-3 font-medium">{t.topic}</td>
                    <td className="py-3 text-right text-white/75">{t.mentions}</td>
                    <td className="py-3 pl-6">
                      <div className="flex h-2 gap-0.5" role="img" aria-label={`${t.positive} positive, ${t.neutral} neutral, ${t.negative} negative`}>
                        {(["positive", "neutral", "negative"] as const).map((k) =>
                          t[k] > 0 ? (
                            <span key={k} className="rounded-full first:rounded-l-full" style={{ width: `${pct(t[k], t.mentions)}%`, background: SENTIMENT_COLOR[k] }} />
                          ) : null,
                        )}
                      </div>
                    </td>
                    <td className="py-3 text-right font-medium">{t.positiveShare.toFixed(0)}%</td>
                    <td className="py-3 text-right">
                      <span className={cx("inline-flex items-center gap-1", Math.abs(t.trend) < 1 ? "text-white/45" : t.trend > 0 ? "text-emerald-300" : "text-red-300")}>
                        {Math.abs(t.trend) >= 1 && <Icon name={t.trend > 0 ? "trendUp" : "trendDown"} className="size-3.5" />}
                        {Math.abs(t.trend) < 1 ? "Steady" : `${t.trend > 0 ? "+" : "−"}${Math.abs(t.trend).toFixed(0)} pts`}
                      </span>
                    </td>
                    <td className="py-3 pl-6">
                      <Sparkline values={t.weekly} className="h-7 w-28" />
                    </td>
                    <td className="py-3 text-right">
                      <Badge tone={v.tone}>{v.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-white/50">
          {(["positive", "neutral", "negative"] as const).map((k) => (
            <span key={k} className="flex items-center gap-1.5 capitalize">
              <span className="size-2.5 rounded-[3px]" style={{ background: SENTIMENT_COLOR[k] }} />
              {k}
            </span>
          ))}
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Positive share by month"
          description="Share of reviews with 4–5 stars, 2026"
          table={{ head: ["Month", "Positive share", "Reviews"], rows: months.map((m) => [m.label, `${pct(m.sentiment.positive, m.count).toFixed(1)}%`, m.count]) }}
        >
          <LineChart
            labels={months.map((m) => m.label)}
            series={[{ name: "Positive share", color: SENTIMENT_COLOR.positive, values: months.map((m) => (m.count ? pct(m.sentiment.positive, m.count) : null)) }]}
            domain={[60, 100]}
            format={(n) => `${n.toFixed(0)}%`}
            reference={{ value: 85, label: "Goal" }}
            area
          />
        </ChartCard>
        <Panel className="p-5 sm:p-6">
          <PanelHeader title="Review languages" description="Replies go out in the reviewer's language" icon="globe" />
          <ul className="mt-5 space-y-4">
            {languages.map((l) => (
              <li key={l.code}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-medium">{l.label}</span>
                  <span className="text-white/50 tabular-nums">
                    {l.count} reviews · {l.rating.toFixed(2)} ★
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-sky/12">
                  <div className="h-full rounded-full bg-sky" style={{ width: `${l.share}%` }} />
                </div>
                <p className="mt-1 text-[12px] text-white/40">{l.share.toFixed(0)}% of reviews</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function summarizeLanguages(list: ReturnType<typeof useDashboard>["reviews"]) {
  return (
    [
      { code: "de", label: "German" },
      { code: "en", label: "English" },
    ] as const
  ).map((l) => {
    const hits = list.filter((r) => r.language === l.code);
    return { ...l, count: hits.length, share: pct(hits.length, list.length), rating: summarize(hits).avgRating };
  });
}

function PhrasePanel({
  title,
  description,
  icon,
  rows,
  color,
  filename,
  negative = false,
}: {
  title: string;
  description: string;
  icon: "thumbUp" | "thumbDown";
  rows: { phrase: string; count: number }[];
  color: string;
  filename: string;
  negative?: boolean;
}) {
  return (
    <ChartCard
      title={title}
      description={description}
      table={{ head: ["Phrase", "Mentions"], rows: rows.map((r) => [r.phrase, r.count]) }}
      action={
        <Button size="sm" variant="ghost" icon="download" onClick={() => downloadCsv(filename, [["Phrase", "Mentions"], ...rows.map((r) => [r.phrase, r.count])])}>
          CSV
        </Button>
      }
    >
      <div className={cx("mb-4 flex items-center gap-2 text-sm", negative ? "text-red-200" : "text-sky")}>
        <Icon name={icon} className="size-4" />
        Top {rows.length} phrases
      </div>
      {rows.length ? (
        <BarList rows={rows.map((r) => ({ key: r.phrase, label: r.phrase, value: r.count }))} color={color} />
      ) : (
        <p className="py-8 text-center text-sm text-white/45">Nothing to show for this period.</p>
      )}
    </ChartCard>
  );
}
