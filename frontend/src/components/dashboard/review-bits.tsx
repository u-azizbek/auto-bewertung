"use client";

import type { DemoReview, ReviewStatus } from "@/lib/demo/data";

import { Badge, type BadgeTone } from "./ui";
import type { IconName } from "./icons";

const STATUS: Record<ReviewStatus, { label: string; tone: BadgeTone; icon: IconName }> = {
  processing: { label: "AI drafting", tone: "info", icon: "sparkle" },
  drafted: { label: "Draft ready", tone: "action", icon: "sparkle" },
  needs_manual: { label: "Needs a person", tone: "warning", icon: "user" },
  published: { label: "Replied", tone: "good", icon: "check" },
  skipped: { label: "No reply", tone: "neutral", icon: "skip" },
};

export function StatusBadge({ status }: { status: ReviewStatus }) {
  const s = STATUS[status];
  return (
    <Badge tone={s.tone} icon={s.icon}>
      {s.label}
    </Badge>
  );
}

export function SentimentBadge({ sentiment }: { sentiment: DemoReview["sentiment"] }) {
  const tone = { positive: "good", neutral: "neutral", negative: "critical" } as const;
  return <Badge tone={tone[sentiment]}>{sentiment[0].toUpperCase() + sentiment.slice(1)}</Badge>;
}

export const CONFIDENCE: Record<string, { label: string; tone: BadgeTone }> = {
  high: { label: "High confidence", tone: "good" },
  medium: { label: "Medium confidence", tone: "warning" },
  low: { label: "Low confidence", tone: "critical" },
};
