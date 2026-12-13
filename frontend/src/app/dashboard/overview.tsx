"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { BarList, ChartCard, ColumnChart, Legend, SegmentedBar, SENTIMENT_COLOR, Sparkline } from "@/components/dashboard/charts";
import { Icon, Stars } from "@/components/dashboard/icons";
import { SentimentBadge, StatusBadge } from "@/components/dashboard/review-bits";
import { locationName, useDashboard } from "@/components/dashboard/store";
import {
  Avatar,
  ButtonLink,
  cx,
  Delta,
  Meter,
  PageHeader,
  Panel,
  PanelHeader,
  Segmented,
  StatTile,
} from "@/components/dashboard/ui";
import {
  averageRating,
  between,
  buckets,
  DAY,
  compare,
  formatHours,
  formatNumber,
  pct,
  phraseCounts,
  queueCounts,
  RANGES,
  rangeDays,
  ratingDistribution,
  relativeTime,
  summarize,
  type RangeKey,
} from "@/lib/demo/stats";
import { NOW } from "@/lib/demo/data";

const SENTIMENT_SERIES = [
  { name: "Positive", color: SENTIMENT_COLOR.positive },
  { name: "Neutral", color: SENTIMENT_COLOR.neutral },
  { name: "Negative", color: SENTIMENT_COLOR.negative },
];

export function Overview() {
  const { reviews, allReviews, locations, locationId, setLocationId, me } = useDashboard();
  const [range, setRange] = useState<RangeKey>("30d");
  const days = rangeDays(range);
  const rangeLabel = RANGES.find((r) => r.key === range)!.label.toLowerCase();

  const { current, previous } = useMemo(() => compare(reviews, days), [reviews, days]);
  const series = useMemo(() => buckets(reviews, days), [reviews, days]);
  const queue = queueCounts(reviews);
  const lifetimeRating = averageRating(reviews);
  const inRange = useMemo(() => between(reviews, NOW - days * DAY, NOW + 1), [reviews, days]);
  const firstName = me?.full_name?.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title={firstName ? `Welcome back, ${firstName}` : "Overview"}
        highlight={locationName(locations, locationId)}
        description="How your reviews and replies are doing, and what needs your attention."
        actions={
          <Segmented
            label="Date range"
            value={range}
            onChange={setRange}
            options={RANGES.map((r) => ({ value: r.key, label: r.key === "12m" ? "12 months" : r.label.replace("Last ", "") }))}
          />
        }
      />

      {queue.needsReply > 0 && (
        <Panel className="relative overflow-hidden border-signal/20 p-5 sm:p-6">
          <div aria-hidden className="glow-signal absolute -top-24 -right-16 size-80" />
          <div className="relative flex flex-wrap items-center gap-5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-signal/15 text-signal shadow-[0_0_32px_-8px_rgba(255,92,138,0.9)]">
              <Icon name="inbox" className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-lg font-medium">
                {queue.needsReply} {queue.needsReply === 1 ? "review needs" : "reviews need"} a reply
              </p>
              <p className="mt-0.5 text-[15px] text-white/55">
                {queue.drafted} AI drafts are ready to approve, {queue.manual} need a person to write the reply
                {queue.processing > 0 && `, ${queue.processing} still being drafted`}.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ButtonLink href="/dashboard/inbox?filter=needs_manual" variant="secondary" size="md">
                Answer manually
              </ButtonLink>
              <ButtonLink href="/dashboard/approvals" variant="primary" size="md" icon="check">
                Review {queue.drafted} drafts
              </ButtonLink>
            </div>
          </div>
        </Panel>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Average rating"
          value={lifetimeRating.toFixed(1)}
          unit="/ 5"
          icon="star"
          footer={<Delta value={current.avgRating - previous.avgRating} digits={2} label={`${rangeLabel}, vs before`} />}
        >
          <div className="flex items-center gap-2">
            <Stars value={lifetimeRating} />
            <span className="text-[13px] text-white/45">{formatNumber(reviews.length)} reviews</span>
          </div>
        </StatTile>
        <StatTile
          label="Response rate"
          value={current.responseRate.toFixed(0)}
          unit="%"
          icon="message"
          tone="good"
          footer={<Delta value={current.responseRate - previous.responseRate} suffix=" pts" label="vs previous period" />}
        >
          <Meter value={current.responseRate} tone="good" label="Response rate" />
        </StatTile>
        <StatTile
          label="Average response time"
          value={formatHours(current.avgResponseHours).split(" ")[0]}
          unit={formatHours(current.avgResponseHours).split(" ")[1]}
          icon="clock"
          tone="warning"
          footer={
            <Delta
              value={current.avgResponseHours - previous.avgResponseHours}
              suffix=" h"
              goodWhenUp={false}
              label="vs previous period"
            />
          }
        >
          <p className="text-[13px] text-white/45">From new review to published reply</p>
        </StatTile>
        <StatTile
          label={`New reviews, ${rangeLabel}`}
          value={formatNumber(current.count)}
          icon="inbox"
          tone="signal"
          footer={<Delta value={pct(current.count - previous.count, previous.count)} suffix="%" digits={0} label="vs previous period" />}
        >
          <Sparkline values={series.map((b) => b.count)} />
        </StatTile>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Review volume"
          description={`New reviews per ${days <= 30 ? "day" : days <= 90 ? "week" : "month"}, by sentiment`}
          legend={<Legend series={SENTIMENT_SERIES} />}
          table={{
            head: ["Period", "Positive", "Neutral", "Negative", "Total"],
            rows: series.map((b) => [b.label, b.sentiment.positive, b.sentiment.neutral, b.sentiment.negative, b.count]),
          }}
        >
          <ColumnChart
            series={SENTIMENT_SERIES}
            data={series.map((b) => ({ label: b.label, values: [b.sentiment.positive, b.sentiment.neutral, b.sentiment.negative] }))}
            height={260}
          />
        </ChartCard>
        <SentimentPanel reviews={inRange} rangeLabel={rangeLabel} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <ChartCard
          title="Rating breakdown"
          description={`Stars given, ${rangeLabel}`}
          table={{ head: ["Stars", "Reviews"], rows: ratingDistribution(inRange).map((d) => [`${d.stars} stars`, d.count]) }}
        >
          <BarList
            rows={ratingDistribution(inRange).map((d) => ({
              key: String(d.stars),
              label: (
                <span className="flex items-center gap-1.5">
                  {d.stars}
                  <Icon name="star" className="size-3.5 text-amber-300" />
                  <span className="text-white/45">{d.stars === 1 ? "star" : "stars"}</span>
                </span>
              ),
              value: d.count,
            }))}
          />
        </ChartCard>
        <TopPhrases reviews={inRange} />
        <LocationTable
          className="lg:col-span-2 xl:col-span-1"
          rows={locations.map((l) => {
            const list = allReviews.filter((r) => r.locationId === l.id);
            const s = summarize(between(list, NOW - days * DAY, NOW + 1));
            return { id: l.id, name: l.name, city: l.city, rating: averageRating(list), waiting: queueCounts(list).needsReply, responseRate: s.responseRate };
          })}
          selected={locationId}
          onSelect={setLocationId}
        />
      </div>

      <LatestFeedback />
    </div>
  );
}

function SentimentPanel({ reviews, rangeLabel }: { reviews: ReturnType<typeof useDashboard>["reviews"]; rangeLabel: string }) {
  const s = summarize(reviews).sentiment;
  const total = s.positive + s.neutral + s.negative;
  const parts = [
    { name: "Positive", value: s.positive, color: SENTIMENT_COLOR.positive },
    { name: "Neutral", value: s.neutral, color: SENTIMENT_COLOR.neutral },
    { name: "Negative", value: s.negative, color: SENTIMENT_COLOR.negative },
  ];
  return (
    <ChartCard
      title="Customer sentiment"
      description={`Share of reviews, ${rangeLabel}`}
      table={{ head: ["Sentiment", "Reviews", "Share"], rows: parts.map((p) => [p.name, p.value, `${pct(p.value, total).toFixed(0)}%`]) }}
    >
      <div className="flex h-full flex-col">
        <p className="flex items-baseline gap-2">
          <span className="text-[52px] leading-none font-semibold tracking-tight">{pct(s.positive, total).toFixed(0)}%</span>
          <span className="text-white/50">positive</span>
        </p>
        <p className="mt-2 text-sm text-white/50">
          From {formatNumber(total)} reviews. 4–5 stars count as positive, 3 as neutral, 1–2 as negative.
        </p>
        <div className="mt-6">
          <SegmentedBar parts={parts} label="Sentiment split" />
        </div>
        <div className="mt-4">
          <Legend series={parts} />
        </div>
        <Link href="/dashboard/insights" className="mt-auto inline-flex items-center gap-1.5 pt-6 text-sm text-sky hover:underline">
          See what customers talk about
          <Icon name="arrow" className="size-4" />
        </Link>
      </div>
    </ChartCard>
  );
}

function TopPhrases({ reviews }: { reviews: ReturnType<typeof useDashboard>["reviews"] }) {
  const [kind, setKind] = useState<"praise" | "complaints">("praise");
  const rows = phraseCounts(reviews, kind).slice(0, 6);
  return (
    <ChartCard
      title="What customers mention"
      description="Most frequent phrases in reviews"
      table={{ head: ["Phrase", "Mentions"], rows: rows.map((r) => [r.phrase, r.count]) }}
      action={
        <Segmented
          size="sm"
          label="Phrase type"
          value={kind}
          onChange={setKind}
          options={[
            { value: "praise", label: "Praise" },
            { value: "complaints", label: "Issues" },
          ]}
        />
      }
    >
      {rows.length ? (
        <BarList
          rows={rows.map((r) => ({ key: r.phrase, label: r.phrase, value: r.count }))}
          color={kind === "praise" ? SENTIMENT_COLOR.positive : SENTIMENT_COLOR.negative}
        />
      ) : (
        <p className="py-8 text-center text-sm text-white/45">Nothing mentioned in this period.</p>
      )}
    </ChartCard>
  );
}

function LocationTable({
  rows,
  selected,
  onSelect,
  className,
}: {
  rows: { id: string; name: string; city: string; rating: number; waiting: number; responseRate: number }[];
  selected: string;
  onSelect: (id: string) => void;
  className?: string;
}) {
  return (
    <Panel className={cx("p-5 sm:p-6", className)}>
      <PanelHeader title="Locations" description="Click a row to focus the dashboard on it" />
      <table className="mt-4 w-full text-sm">
        <thead className="text-left text-[13px] text-white/45">
          <tr>
            <th scope="col" className="pb-2 font-medium">Location</th>
            <th scope="col" className="pb-2 text-right font-medium">Rating</th>
            <th scope="col" className="pb-2 text-right font-medium">Replied</th>
            <th scope="col" className="pb-2 text-right font-medium">Waiting</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {[...rows]
            .sort((a, b) => b.rating - a.rating)
            .map((r) => (
              <tr
                key={r.id}
                onClick={() => onSelect(selected === r.id ? "all" : r.id)}
                className={cx("cursor-pointer border-t border-white/5 transition hover:bg-white/4", selected === r.id && "bg-sky/8")}
              >
                <td className="py-2.5 pr-2">
                  <button type="button" className="text-left focus-visible:outline-2 focus-visible:outline-sky" aria-pressed={selected === r.id}>
                    <span className="block font-medium">{r.name.replace("Bäckerei ", "")}</span>
                    <span className="text-[12px] text-white/45">{r.city}</span>
                  </button>
                </td>
                <td className="py-2.5 text-right">
                  <span className="inline-flex items-center gap-1">
                    {r.rating.toFixed(2)}
                    <Icon name="star" className="size-3 text-amber-300" />
                  </span>
                </td>
                <td className="py-2.5 text-right text-white/75">{r.responseRate.toFixed(0)}%</td>
                <td className="py-2.5 text-right">
                  {r.waiting > 0 ? <span className="font-medium text-[#ffb3c8]">{r.waiting}</span> : <span className="text-white/35">0</span>}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </Panel>
  );
}

function LatestFeedback() {
  const { reviews, locations } = useDashboard();
  const [tab, setTab] = useState<"all" | "positive" | "negative">("all");
  const list = reviews.filter((r) => tab === "all" || r.sentiment === tab).slice(0, 6);
  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeader
        title="Latest customer feedback"
        description="The newest reviews and where each one stands"
        action={
          <div className="flex items-center gap-2">
            <Segmented
              size="sm"
              label="Feedback filter"
              value={tab}
              onChange={setTab}
              options={[
                { value: "all", label: "All" },
                { value: "positive", label: "Positive" },
                { value: "negative", label: "Negative" },
              ]}
            />
            <ButtonLink href="/dashboard/inbox" size="sm" variant="ghost">
              Open inbox
              <Icon name="arrow" className="size-4" />
            </ButtonLink>
          </div>
        }
      />
      <ul className="mt-5 grid gap-3 md:grid-cols-2">
        {list.map((r) => (
          <li key={r.id}>
            <Link
              href={`/dashboard/inbox?review=${r.id}`}
              className="well flex h-full gap-3 rounded-2xl p-4 transition hover:border-white/15 hover:bg-white/[0.03]"
            >
              <Avatar name={r.author} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{r.author}</span>
                  <Stars value={r.rating} className="size-3.5" />
                </div>
                <p className="text-[13px] text-white/45">
                  {locationName(locations, r.locationId)} · {relativeTime(r.createdAt)}
                </p>
                <p className="mt-2 line-clamp-2 text-[15px] leading-relaxed text-white/80">{r.text}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <StatusBadge status={r.status} />
                  <SentimentBadge sentiment={r.sentiment} />
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
