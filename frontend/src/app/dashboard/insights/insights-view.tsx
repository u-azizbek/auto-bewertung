"use client";

import { useMemo, useState } from "react";

import { BarList, ChartCard, LineChart, SENTIMENT_COLOR, Sparkline } from "@/components/dashboard/charts";
import { Icon } from "@/components/dashboard/icons";
import { locationName, useApi, useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, ErrorNote, LoadingBlocks, PageHeader, Panel, PanelHeader, Segmented, type BadgeTone } from "@/components/dashboard/ui";
import type { Insights } from "@/lib/dashboard-api";
import { bucketLabel, downloadCsv, pct, RANGES, type RangeKey } from "@/lib/format";

function verdict(share: number, mentions: number): { label: string; tone: BadgeTone } {
  if (mentions < 5) return { label: "Too few to judge", tone: "neutral" };
  if (share >= 90) return { label: "Excellent", tone: "good" };
  if (share >= 75) return { label: "Good", tone: "info" };
  if (share >= 55) return { label: "Watch", tone: "warning" };
  return { label: "Needs attention", tone: "critical" };
}

export function InsightsView() {
  const { locations, locationId, orgId, scope } = useDashboard();
  const [range, setRange] = useState<RangeKey>("90d");
  const { data, error } = useApi<Insights>(orgId ? `/dashboard/insights${scope({ range })}` : null);
  const months = useMemo(
    () => (data ? data.months.items.map((m) => ({ ...m, label: bucketLabel(m.start, "month") })) : []),
    [data],
  );

  const header = (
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
  );
  if (!data) return <div className="space-y-6">{header}{error ? <ErrorNote message={error} /> : <LoadingBlocks tiles={0} />}</div>;
  const { praise, complaints, topics, languages } = data;
  const positiveShares = months.filter((m) => m.count).map((m) => pct(m.sentiment.positive, m.count));
  const floor = Math.max(0, Math.min(60, Math.floor(Math.min(...positiveShares, 60) / 10) * 10));

  return (
    <div className="space-y-6">
      {header}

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
                  ...topics.map((t) => [t.topic, t.mentions, t.positive, t.neutral, t.negative, t.positive_share.toFixed(0), t.trend === null ? "" : t.trend.toFixed(1)]),
                ])
              }
            >
              Export
            </Button>
          }
        />
        <div className="dash-scroll mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="text-left text-[13px] text-ink/45">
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
                const v = verdict(t.positive_share, t.mentions);
                return (
                  <tr key={t.topic} className="border-t border-ink/5">
                    <td className="py-3 font-medium">{t.topic}</td>
                    <td className="py-3 text-right text-ink/75">{t.mentions}</td>
                    <td className="py-3 pl-6">
                      <div className="flex h-2 gap-0.5" role="img" aria-label={`${t.positive} positive, ${t.neutral} neutral, ${t.negative} negative`}>
                        {(["positive", "neutral", "negative"] as const).map((k) =>
                          t[k] > 0 ? (
                            <span key={k} className="rounded-full first:rounded-l-full" style={{ width: `${pct(t[k], t.mentions)}%`, background: SENTIMENT_COLOR[k] }} />
                          ) : null,
                        )}
                      </div>
                    </td>
                    <td className="py-3 text-right font-medium">{t.positive_share.toFixed(0)}%</td>
                    <td className="py-3 text-right">
                      {t.trend === null ? (
                        <span className="text-ink/35" title="Too few mentions to compare">
                          –
                        </span>
                      ) : (
                        <span className={cx("inline-flex items-center gap-1", Math.abs(t.trend) < 1 ? "text-ink/45" : t.trend > 0 ? "text-success" : "text-error")}>
                          {Math.abs(t.trend) >= 1 && <Icon name={t.trend > 0 ? "trendUp" : "trendDown"} className="size-3.5" />}
                          {Math.abs(t.trend) < 1 ? "Steady" : `${t.trend > 0 ? "+" : "−"}${Math.abs(t.trend).toFixed(0)} pts`}
                        </span>
                      )}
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
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink/50">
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
          description="Share of reviews with 4–5 stars, last 12 months"
          table={{ head: ["Month", "Positive share", "Reviews"], rows: months.map((m) => [m.label, `${pct(m.sentiment.positive, m.count).toFixed(1)}%`, m.count]) }}
        >
          <LineChart
            labels={months.map((m) => m.label)}
            series={[{ name: "Positive share", color: SENTIMENT_COLOR.positive, values: months.map((m) => (m.count ? pct(m.sentiment.positive, m.count) : null)) }]}
            domain={[floor, 100]}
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
                  <span className="text-ink/50 tabular-nums">
                    {l.count} reviews · {l.avg_rating.toFixed(2)} ★
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand/12">
                  <div className="h-full rounded-full bg-brand" style={{ width: `${l.share}%` }} />
                </div>
                <p className="mt-1 text-[12px] text-ink/40">{l.share.toFixed(0)}% of reviews</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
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
      <div className={cx("mb-4 flex items-center gap-2 text-sm", negative ? "text-error" : "text-brand")}>
        <Icon name={icon} className="size-4" />
        Top {rows.length} phrases
      </div>
      {rows.length ? (
        <BarList rows={rows.map((r) => ({ key: r.phrase, label: r.phrase, value: r.count }))} color={color} />
      ) : (
        <p className="py-8 text-center text-sm text-ink/45">Nothing to show for this period.</p>
      )}
    </ChartCard>
  );
}
