// Formatting helpers for the dashboard. Dates are shown in the browser's time zone.

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const browserTimeZone = () =>
  typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Europe/Berlin";

const toDate = (t: number | string | Date) => (t instanceof Date ? t : new Date(t));

export function formatDate(t: number | string | Date, withYear = false): string {
  const d = toDate(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ""}`;
}

export function formatMonth(t: number | string | Date, withYear = false): string {
  const d = toDate(t);
  return withYear ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : MONTHS[d.getMonth()];
}

export function formatTime(t: number | string | Date): string {
  const d = toDate(t);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "5 min ago", "yesterday", "3 Dec". Call only after data has loaded (uses the clock). */
export function relativeTime(t: number | string | Date): string {
  const ts = toDate(t).getTime();
  const mins = Math.round((Date.now() - ts) / 60_000);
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

export function formatHours(h: number | null | undefined): string {
  if (h == null || !Number.isFinite(h)) return "–";
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h >= 72) return `${(h / 24).toFixed(h >= 240 ? 0 : 1)} days`;
  return h < 10 ? `${h.toFixed(1)} h` : `${Math.round(h)} h`;
}

export const pct = (part: number, whole: number) => (whole ? (part / whole) * 100 : 0);

export type RangeKey = "7d" | "30d" | "90d" | "12m";
export const RANGES: { key: RangeKey; label: string; days: number }[] = [
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 90 days", days: 90 },
  { key: "12m", label: "Last 12 months", days: 365 },
];
export const rangeDays = (key: RangeKey) => RANGES.find((r) => r.key === key)!.days;

/** Label for a time bucket from the API: a day, the week starting that day, or a month. */
export function bucketLabel(start: string, unit: "day" | "week" | "month"): string {
  return unit === "month" ? formatMonth(start) : formatDate(start);
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Starts a file download from an API URL (the session cookie goes along). */
export function download(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English",
  de: "German",
  ja: "Japanese",
  ko: "Korean",
  zh: "Chinese",
  es: "Spanish",
  fr: "French",
  it: "Italian",
  pt: "Portuguese",
};
export const languageName = (code: string | null | undefined) =>
  code ? (LANGUAGE_NAMES[code] ?? code.toUpperCase()) : "Unknown";

/** Small tables already on screen, saved as CSV in the browser. */
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  download(url);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
