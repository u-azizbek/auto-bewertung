// Typed client for the dashboard endpoints, and the review shape the UI works with.

import { ApiError, type Role } from "./api";

// ---------- shared ----------

export type Sentiment = "positive" | "neutral" | "negative";
export type ReplySource = "ai" | "ai_edited" | "manual";
export type PersonaKey = "store_manager" | "customer_success" | "formal";
export type AlertKind = "critical" | "warning" | "info" | "good";

export const PERSONA_LABEL: Record<PersonaKey, string> = {
  store_manager: "Store manager",
  customer_success: "Customer care",
  formal: "Formal",
};

export interface Summary {
  count: number;
  avg_rating: number | null;
  replied: number;
  response_rate: number;
  avg_response_hours: number | null;
  median_response_hours: number | null;
  within_24h: number;
  sentiment: Record<Sentiment, number>;
  sources: Record<ReplySource, number>;
}

export interface Bucket extends Summary {
  start: string;
  end: string;
}

export interface Series {
  unit: "day" | "week" | "month";
  items: Bucket[];
}

export interface PhraseCount {
  phrase: string;
  count: number;
}

export interface QueueCounts {
  drafted: number;
  manual: number;
  processing: number;
  needs_reply: number;
  published: number;
  skipped: number;
  unanswered: number;
  all: number;
}

// ---------- pages ----------

export interface Overview {
  now: string;
  range_days: number;
  lifetime: { count: number; avg_rating: number | null };
  current: Summary;
  previous: Summary;
  series: Series;
  rating_distribution: { stars: number; count: number }[];
  phrases: { praise: PhraseCount[]; complaints: PhraseCount[] };
  queue: QueueCounts;
  locations: { id: string; name: string; city: string | null; rating: number | null; waiting: number; response_rate: number }[];
}

export interface Analytics {
  now: string;
  current: Summary;
  previous: Summary;
  months: Series;
  locations: {
    id: string;
    name: string;
    city: string | null;
    monthly_rating: (number | null)[];
    last_30_days: Summary;
  }[];
}

export interface TopicRow {
  topic: string;
  mentions: number;
  positive: number;
  neutral: number;
  negative: number;
  positive_share: number;
  trend: number | null; // null when there are too few mentions to compare
  weekly: number[];
}

export interface Insights {
  now: string;
  range_days: number;
  summary: Summary;
  praise: PhraseCount[];
  complaints: PhraseCount[];
  topics: TopicRow[];
  months: Series;
  languages: { code: string; label: string; count: number; share: number; avg_rating: number }[];
}

export interface MonthReport extends Bucket {
  in_progress: boolean;
  top_praise: string | null;
  top_complaint: string | null;
}

export interface LocationStats {
  id: string;
  organization_id: string;
  name: string;
  city: string | null;
  address: string | null;
  google_location_name: string | null;
  persona_key: PersonaKey;
  auto_publish_enabled: boolean;
  last_synced_at: string | null;
  connected: boolean;
  review_count: number;
  avg_rating: number | null;
  avg_rating_90d: number | null;
  waiting: number;
  response_rate_30d: number;
}

export interface Alert {
  id: string;
  kind: AlertKind;
  rule: string;
  title: string;
  body: string;
  href: string | null;
  location_id: string | null;
  review_id: string | null;
  created_at: string;
  read: boolean;
}

export type Tone = "friendly" | "professional" | "warm" | "formal";
export interface AiSettings {
  auto_positive: boolean;
  auto_negative: boolean;
  tone: Tone;
  length: "short" | "standard" | "detailed";
  reply_language: "match" | "en" | "de";
  mention_topics: boolean;
  sign_off: string;
  business_context: string;
  avoid_words: string[];
  apologize: boolean;
  offer_contact: boolean;
  contact_channel: string;
  manual_below_stars: number;
}

export interface AlertRules {
  low_rating: boolean;
  needs_person: boolean;
  rating_drop: boolean;
  drafts_waiting: boolean;
  sync_problems: boolean;
}

export interface Organization {
  id: string;
  name: string;
  role: Role;
  is_simulation: boolean;
  google_connected: boolean;
  ai_connected: boolean;
  ai_settings: AiSettings;
  alert_rules: AlertRules;
}

export interface Member {
  user_id: string;
  email: string;
  full_name: string | null;
  role: Role;
  joined_at: string;
}

export interface PreviewReply {
  review_id: string | null;
  author: string;
  rating: number;
  language: string;
  text: string;
  topics: string[];
  reply: string;
}

// ---------- reviews ----------

type ApiReviewStatus =
  | "new"
  | "processing"
  | "needs_manual"
  | "drafted"
  | "approved"
  | "published"
  | "publish_failed"
  | "ignored"
  | "unanswered";

export interface ApiDraft {
  id: string;
  status: "pending" | "approved" | "rejected" | "published";
  generated_text: string;
  final_text: string | null;
  confidence: number | null;
  guardrail_flags: string[];
  model: string;
  created_at: string;
}

export interface ApiReview {
  id: string;
  location_id: string;
  reviewer_display_name: string | null;
  star_rating: number;
  comment: string | null;
  translation: string | null;
  language: string | null;
  status: ApiReviewStatus;
  route_reason: string | null;
  topics: string[];
  phrases: { praise?: string[]; complaints?: string[] };
  review_created_at: string;
  existing_reply: string | null;
  replied_at: string | null;
  reply_source: ReplySource | null;
  replied_by: string | null;
  drafts: ApiDraft[];
}

export type ReviewStatus = "processing" | "drafted" | "needs_manual" | "published" | "skipped" | "no_reply";
export type Confidence = "high" | "medium" | "low";

/** A review as the UI shows it. */
export interface Review {
  id: string;
  locationId: string;
  author: string;
  rating: number;
  text: string;
  translation: string | null;
  language: string | null;
  createdAt: number;
  sentiment: Sentiment;
  topics: string[];
  status: ReviewStatus;
  routeReason?: string;
  draft?: {
    id: string;
    text: string; // what will be published: the saved edit, or the generated text
    generated: string;
    confidence: Confidence;
    flags: string[];
    version: number;
    template: boolean;
  };
  reply?: { text: string; at: number; source: ReplySource; by: string };
}

const ROUTE_LABELS: Record<string, string> = {
  legal_or_threat: "Mentions legal action",
  prompt_injection: "Possible prompt injection",
  vulgarity: "Offensive language",
  low_rating_rule: "Low rating: answered by a person",
  llm_refusal: "AI declined to draft",
  pipeline_error: "AI drafting failed",
  empty_comment: "No text to reply to",
  "guardrail:monetary_commitment": "Draft held back: offered money",
  "guardrail:unapproved_contact_info": "Draft held back: contact details",
  "guardrail:prompt_leak": "Draft held back: safety check",
};

const FLAG_LABELS: Record<string, string> = {
  very_short: "Very short",
  monetary_commitment: "Offers money",
  unapproved_contact_info: "Contact details",
  too_long: "Too long",
};

function routeLabel(reason: string | null): string | undefined {
  if (!reason) return undefined;
  return ROUTE_LABELS[reason] ?? ROUTE_LABELS[reason.split(",")[0]] ?? "Needs a person";
}

const STATUS_MAP: Record<ApiReviewStatus, ReviewStatus> = {
  new: "processing",
  processing: "processing",
  drafted: "drafted",
  needs_manual: "needs_manual",
  publish_failed: "needs_manual",
  approved: "published",
  published: "published",
  ignored: "skipped",
  unanswered: "no_reply",
};

export const sentimentOf = (rating: number): Sentiment =>
  rating >= 4 ? "positive" : rating === 3 ? "neutral" : "negative";

export function toReview(r: ApiReview): Review {
  const pending = r.drafts.filter((d) => d.status === "pending").at(-1);
  const generatedCount = r.drafts.filter((d) => d.model !== "human").length;
  const confidence: Confidence | undefined =
    pending?.confidence == null ? undefined : pending.confidence >= 0.8 ? "high" : pending.confidence >= 0.5 ? "medium" : "low";
  return {
    id: r.id,
    locationId: r.location_id,
    author: r.reviewer_display_name || "Google user",
    rating: r.star_rating,
    text: r.comment ?? "",
    translation: r.translation,
    language: r.language,
    createdAt: Date.parse(r.review_created_at),
    sentiment: sentimentOf(r.star_rating),
    topics: r.topics,
    status: STATUS_MAP[r.status],
    routeReason: routeLabel(r.route_reason) ?? (r.status === "publish_failed" ? "Publishing to Google failed" : undefined),
    draft: pending
      ? {
          id: pending.id,
          text: pending.final_text ?? pending.generated_text,
          generated: pending.generated_text,
          confidence: confidence ?? "medium",
          flags: pending.guardrail_flags.map((f) => FLAG_LABELS[f] ?? f),
          version: Math.max(generatedCount, 1),
          template: pending.model.startsWith("template"),
        }
      : undefined,
    reply:
      r.existing_reply && r.replied_at
        ? {
            text: r.existing_reply,
            at: Date.parse(r.replied_at),
            source: r.reply_source ?? "manual",
            by: r.replied_by ?? "Your team",
          }
        : undefined,
  };
}

export interface ReviewPage {
  items: ApiReview[];
  total: number;
  counts: Record<"needs_reply" | "drafted" | "needs_manual" | "published" | "no_reply" | "all", number>;
}

// ---------- requests ----------

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) {
    let detail = `${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {}
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const send = <T>(method: "POST" | "PUT" | "PATCH", path: string, body?: unknown) =>
  apiFetch<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

export function query(params: Record<string, string | number | null | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
}
