"use client";

import { useState } from "react";

import type { DemoReview } from "@/lib/demo/data";
import { wordCount } from "@/lib/demo/reply-composer";
import { formatDate, formatTime, relativeTime } from "@/lib/demo/stats";

import { Icon, Stars } from "./icons";
import { CONFIDENCE, SentimentBadge, StatusBadge } from "./review-bits";
import { locationName, useDashboard } from "./store";
import { Avatar, Badge, Button, cx, Panel, Spinner } from "./ui";

const SOURCE_LABEL = { ai: "AI draft, unchanged", ai_edited: "AI draft, edited", manual: "Written by hand" };

// Why a review skipped the AI, in plain words.
const ROUTE_HELP: Record<string, string> = {
  "Mentions legal action": "Reviews that mention lawyers, lawsuits or injuries are never drafted by AI. Reply yourself, or contact the customer directly.",
  "Possible prompt injection": "This review contains instructions aimed at the AI. To be safe, no draft was written.",
  "Draft held back: offered a refund": "The draft promised money back, which only a person may offer. Edit it or write a new reply.",
};

export function ReviewCard({
  review,
  highlighted = false,
  stacked = false,
}: {
  review: DemoReview;
  highlighted?: boolean;
  /** One column: review above reply, for narrow detail panes. */
  stacked?: boolean;
}) {
  const { locations } = useDashboard();
  return (
    <Panel
      id={`review-${review.id}`}
      className={cx(
        "grid scroll-mt-28 overflow-hidden",
        !stacked && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]",
        highlighted && "ring-2 ring-sky/60",
      )}
    >
      <div className="p-5 sm:p-6">
        <div className="flex gap-3">
          <Avatar name={review.author} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="font-medium">{review.author}</span>
              <span title={`${formatDate(review.createdAt, true)}, ${formatTime(review.createdAt)}`} className="flex items-center gap-1 text-[13px] text-white/45">
                <Icon name="clock" className="size-3.5" />
                {relativeTime(review.createdAt)}
              </span>
            </div>
            <p className="flex items-center gap-1 text-[13px] text-white/45">
              <Icon name="pin" className="size-3.5" />
              {locationName(locations, review.locationId)}
              <span aria-hidden>·</span>
              {review.language === "de" ? "German" : "English"}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <Stars value={review.rating} />
        </div>
        <p className="mt-2.5 text-[15px] leading-relaxed text-white/85">{review.text}</p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          <StatusBadge status={review.status} />
          <SentimentBadge sentiment={review.sentiment} />
          {review.topics.map((t) => (
            <span key={t} className="rounded-full border border-white/10 px-2.5 py-0.5 text-[13px] text-white/55">
              {t}
            </span>
          ))}
        </div>
      </div>
      <div className={cx("border-t border-white/6 bg-black/10 p-5 sm:p-6", !stacked && "lg:border-t-0 lg:border-l")}>
        <ReplyPane review={review} />
      </div>
    </Panel>
  );
}

function ReplyPane({ review }: { review: DemoReview }) {
  switch (review.status) {
    case "processing":
      return (
        <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 text-center">
          <span className="relative grid size-11 place-items-center rounded-2xl bg-sky/12 text-sky">
            <Icon name="sparkle" className="size-5 motion-safe:animate-pulse" />
          </span>
          <p className="font-medium">AI is drafting a reply…</p>
          <p className="max-w-xs text-sm text-white/45">Usually ready within a minute. You&apos;ll see it here.</p>
        </div>
      );
    case "drafted":
      return <DraftEditor key={`${review.id}:${review.draft?.version}`} review={review} />;
    case "needs_manual":
      return <ManualReply key={`${review.id}:${review.draft?.version ?? 0}`} review={review} />;
    case "published":
      return <PublishedReply review={review} />;
    case "skipped":
      return (
        <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 text-center text-sm text-white/45">
          <Icon name="skip" className="size-5" />
          No reply was posted for this review.
        </div>
      );
  }
}

function ReplyTextarea({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="well rounded-2xl focus-within:border-sky/50 focus-within:ring-4 focus-within:ring-sky/12">
      <textarea
        aria-label="Reply text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={6}
        className="block w-full resize-y rounded-2xl bg-transparent px-4 py-3 text-[15px] leading-relaxed text-white outline-none placeholder:text-white/30"
      />
      <div className="flex items-center justify-between border-t border-white/6 px-4 py-2 text-[12px] text-white/40">
        <span>{wordCount(value)} words</span>
        <span>{value.length} / 4096</span>
      </div>
    </div>
  );
}

function DraftEditor({ review }: { review: DemoReview }) {
  const { approve, regenerate, skip, saveDraft } = useDashboard();
  const draft = review.draft!;
  const [text, setText] = useState(draft.text);
  const [busy, setBusy] = useState<"regen" | "publish" | null>(null);
  const edited = text.trim() !== draft.text.trim();
  const conf = CONFIDENCE[draft.confidence];

  const run = (kind: "regen" | "publish", fn: () => void) => {
    setBusy(kind);
    setTimeout(fn, kind === "regen" ? 1100 : 600);
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-sky">
          <Icon name="sparkle" className="size-4" />
          AI draft{draft.version > 1 && <span className="text-white/40">· version {draft.version}</span>}
          {edited && <span className="text-white/40">· edited</span>}
        </span>
        <span className="flex flex-wrap gap-1.5">
          {draft.flags.map((f) => (
            <Badge key={f} tone="warning" icon="alert">
              {f}
            </Badge>
          ))}
          <Badge tone={conf.tone}>{conf.label}</Badge>
        </span>
      </div>
      <ReplyTextarea value={text} onChange={setText} />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-1">
          <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => run("regen", () => regenerate(review.id))}>
            {busy === "regen" ? <Spinner /> : <Icon name="refresh" className="size-4" />}
            {busy === "regen" ? "Rewriting…" : "Regenerate"}
          </Button>
          {edited && (
            <Button variant="ghost" size="sm" icon="x" disabled={busy !== null} onClick={() => setText(draft.text)}>
              Undo edits
            </Button>
          )}
          <Button variant="ghost" size="sm" icon="skip" disabled={busy !== null} onClick={() => skip(review.id)}>
            No reply needed
          </Button>
        </div>
        <div className="flex gap-2">
          {edited && (
            <Button size="sm" disabled={busy !== null} onClick={() => saveDraft(review.id, text)}>
              Save draft
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            disabled={busy !== null || !text.trim()}
            onClick={() => run("publish", () => approve(review.id, text))}
          >
            {busy === "publish" ? <Spinner /> : <Icon name="check" className="size-4" />}
            Approve &amp; publish
          </Button>
        </div>
      </div>
    </div>
  );
}

function ManualReply({ review }: { review: DemoReview }) {
  const { replyManually, regenerate, skip } = useDashboard();
  const [text, setText] = useState(review.draft?.text ?? "");
  const [busy, setBusy] = useState<"regen" | "publish" | null>(null);
  const reason = review.routeReason ?? "Needs a person";
  const aiAllowed = reason !== "Mentions legal action";

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.07] p-3.5">
        <p className="flex items-center gap-2 text-sm font-medium text-amber-200">
          <Icon name="shield" className="size-4" />
          {reason}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-white/60">
          {ROUTE_HELP[reason] ?? "The AI didn't draft this one. Write the reply yourself."}
        </p>
      </div>
      <ReplyTextarea value={text} onChange={setText} placeholder={`Write your reply to ${review.author.split(" ")[0]}…`} />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-1">
          {aiAllowed && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy !== null}
              onClick={() => {
                setBusy("regen");
                setTimeout(() => regenerate(review.id), 1100);
              }}
            >
              {busy === "regen" ? <Spinner /> : <Icon name="sparkle" className="size-4" />}
              {busy === "regen" ? "Drafting…" : "Draft with AI anyway"}
            </Button>
          )}
          <Button variant="ghost" size="sm" icon="skip" disabled={busy !== null} onClick={() => skip(review.id)}>
            No reply needed
          </Button>
        </div>
        <Button
          variant="primary"
          size="sm"
          disabled={busy !== null || !text.trim()}
          onClick={() => {
            setBusy("publish");
            setTimeout(() => replyManually(review.id, text), 600);
          }}
        >
          {busy === "publish" ? <Spinner /> : <Icon name="check" className="size-4" />}
          Publish reply
        </Button>
      </div>
    </div>
  );
}

function PublishedReply({ review }: { review: DemoReview }) {
  const reply = review.reply!;
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-emerald-300">
          <Icon name="check" className="size-4" />
          Published reply
        </span>
        <Badge tone={reply.source === "manual" ? "neutral" : "info"} icon={reply.source === "manual" ? "pencil" : "sparkle"}>
          {SOURCE_LABEL[reply.source]}
        </Badge>
      </div>
      <p className="rounded-2xl border border-white/6 bg-white/[0.03] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line text-white/80">
        {reply.text}
      </p>
      <p className="mt-auto text-[13px] text-white/40">
        By {reply.by} · {relativeTime(reply.at)} · replied {formatReplyDelay(reply.at - review.createdAt)} after the review
      </p>
    </div>
  );
}

function formatReplyDelay(ms: number) {
  const h = ms / 3_600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
}
