// Aggregations behind the dashboard's tiles, charts and tables. Pure functions over reviews.

import { NOW, type DemoReview } from "./data";
import { TOPICS, type Sentiment, type Topic } from "./reply-composer";

const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Demo dates are shown in Berlin time; December is CET (UTC+1).
const BERLIN_OFFSET = HOUR;
const local = (ts: number) => new Date(ts + BERLIN_OFFSET);

export function formatDate(ts: number, withYear = false): string {
  const d = local(ts);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ""}`;
}

export function formatTime(ts: number): string {
  const d = local(ts);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

export function relativeTime(ts: number): string {
  const mins = Math.round((NOW - ts) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return days === 1 ? "yesterday" : `${days} days ago`;
  return formatDate(ts, days > 300);
}

const NUMBER = new Intl.NumberFormat("en-US");
export const formatNumber = (n: number) => NUMBER.format(Math.round(n));

export function formatHours(h: number): string {
  if (!Number.isFinite(h)) return "–";
  if (h < 1) return `${Math.round(h * 60)} min`;
  return h < 10 ? `${h.toFixed(1)} h` : `${Math.round(h)} h`;
}

export const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);

// ---------- ranges ----------

export type RangeKey = "7d" | "30d" | "90d" | "12m";
export const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 90 days", days: 90 },
  { key: "12m", label: "Last 12 months", days: 365 },
];
export const rangeDays = (key: RangeKey) => RANGES.find((r) => r.key === key)!.days;

export const between = (reviews: DemoReview[], from: number, to: number) =>
  reviews.filter((r) => r.createdAt >= from && r.createdAt < to);

export interface Summary {
  count: number;
  avgRating: number;
  replied: number;
  responseRate: number;
  avgResponseHours: number;
  sentiment: Record<Sentiment, number>;
}

export function summarize(reviews: DemoReview[]): Summary {
  const sentiment = { positive: 0, neutral: 0, negative: 0 };
  let stars = 0;
  let replied = 0;
  let hours = 0;
  for (const r of reviews) {
    stars += r.rating;
    sentiment[r.sentiment]++;
    if (r.reply) {
      replied++;
      hours += (r.reply.at - r.createdAt) / HOUR;
    }
  }
  return {
    count: reviews.length,
    avgRating: reviews.length ? stars / reviews.length : 0,
    replied,
    responseRate: pct(replied, reviews.length),
    avgResponseHours: replied ? hours / replied : NaN,
    sentiment,
  };
}

/** Summary for the range and for the equally long period before it. */
export function compare(reviews: DemoReview[], days: number) {
  const span = days * DAY;
  return {
    current: summarize(between(reviews, NOW - span, NOW + 1)),
    previous: summarize(between(reviews, NOW - 2 * span, NOW - span)),
  };
}

export const averageRating = (reviews: DemoReview[]) =>
  reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

// ---------- time buckets ----------

export interface Bucket {
  label: string;
  from: number;
  to: number;
  count: number;
  sentiment: Record<Sentiment, number>;
  avgRating: number;
  replied: number;
  avgResponseHours: number;
}

const startOfDay = (ts: number) => {
  const d = local(ts);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - BERLIN_OFFSET;
};

function bucketBounds(days: number): { label: string; from: number; to: number }[] {
  const out: { label: string; from: number; to: number }[] = [];
  const today = startOfDay(NOW);
  if (days <= 30) {
    for (let i = days - 1; i >= 0; i--) {
      const from = today - i * DAY;
      out.push({ label: formatDate(from), from, to: from + DAY });
    }
  } else if (days <= 90) {
    for (let i = 12; i >= 0; i--) {
      const to = today + DAY - i * 7 * DAY;
      out.push({ label: formatDate(to - 7 * DAY), from: to - 7 * DAY, to });
    }
  } else {
    const d = local(NOW);
    for (let i = 11; i >= 0; i--) {
      const m = d.getUTCMonth() - i;
      const from = Date.UTC(d.getUTCFullYear(), m, 1) - BERLIN_OFFSET;
      const to = Date.UTC(d.getUTCFullYear(), m + 1, 1) - BERLIN_OFFSET;
      out.push({ label: MONTHS[(m + 12) % 12], from, to });
    }
  }
  return out;
}

export function buckets(reviews: DemoReview[], days: number): Bucket[] {
  return bucketBounds(days).map((b) => {
    const s = summarize(between(reviews, b.from, b.to));
    return {
      ...b,
      count: s.count,
      sentiment: s.sentiment,
      avgRating: s.avgRating,
      replied: s.replied,
      avgResponseHours: s.avgResponseHours,
    };
  });
}

/** Calendar months of 2026 up to now, for year-over-month views. */
export function monthly(reviews: DemoReview[], months = 12): Bucket[] {
  return buckets(reviews, 365).slice(-months);
}

// ---------- breakdowns ----------

export function ratingDistribution(reviews: DemoReview[]) {
  const counts = [0, 0, 0, 0, 0];
  for (const r of reviews) counts[r.rating - 1]++;
  return [5, 4, 3, 2, 1].map((stars) => ({ stars, count: counts[stars - 1] }));
}

export interface TopicRow {
  topic: Topic;
  mentions: number;
  positive: number;
  neutral: number;
  negative: number;
  positiveShare: number;
  /** Change in positive share (points) vs the previous period of the same length. */
  trend: number;
  weekly: number[];
}

export function topicStats(all: DemoReview[], days: number): TopicRow[] {
  const span = days * DAY;
  const current = between(all, NOW - span, NOW + 1);
  const previous = between(all, NOW - 2 * span, NOW - span);
  const share = (list: DemoReview[], t: Topic) => {
    const hits = list.filter((r) => r.topics.includes(t));
    return { hits, positive: pct(hits.filter((r) => r.sentiment === "positive").length, hits.length) };
  };
  const weeks = buckets(all, 90);
  return TOPICS.map((topic) => {
    const { hits, positive } = share(current, topic);
    const prev = share(previous, topic);
    return {
      topic,
      mentions: hits.length,
      positive: hits.filter((r) => r.sentiment === "positive").length,
      neutral: hits.filter((r) => r.sentiment === "neutral").length,
      negative: hits.filter((r) => r.sentiment === "negative").length,
      positiveShare: positive,
      trend: prev.hits.length ? positive - prev.positive : 0,
      weekly: weeks.map((w) => between(all, w.from, w.to).filter((r) => r.topics.includes(topic)).length),
    };
  })
    .filter((t) => t.mentions > 0)
    .sort((a, b) => b.mentions - a.mentions);
}

export function phraseCounts(reviews: DemoReview[], kind: "praise" | "complaints") {
  const counts = new Map<string, number>();
  for (const r of reviews) for (const p of r[kind]) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts.entries()]
    .map(([phrase, count]) => ({ phrase, count }))
    .sort((a, b) => b.count - a.count || a.phrase.localeCompare(b.phrase));
}

export function queueCounts(reviews: DemoReview[]) {
  let drafted = 0;
  let manual = 0;
  let processing = 0;
  for (const r of reviews) {
    if (r.status === "drafted") drafted++;
    else if (r.status === "needs_manual") manual++;
    else if (r.status === "processing") processing++;
  }
  return { drafted, manual, processing, needsReply: drafted + manual + processing };
}

/** Rows for CSV export; quotes every cell. */
export function toCsv(rows: (string | number)[][]): string {
  return rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n");
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const blob = new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
