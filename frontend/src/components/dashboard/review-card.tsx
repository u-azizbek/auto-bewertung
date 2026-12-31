"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import type { Review } from "@/lib/dashboard-api";
import { languageName, wordCount } from "@/lib/format";

import { Icon, Stars } from "./icons";
import { CONFIDENCE, SentimentBadge, StatusBadge } from "./review-bits";
import { RelativeTime } from "./relative-time";
import { locationName, useDashboard } from "./store";
import { Avatar, Badge, Button, cx, Panel, Spinner } from "./ui";

const SOURCE_LABEL = { ai: "AI draft, unchanged", ai_edited: "AI draft, edited", manual: "Written by hand" };

// Why a review skipped the AI, in plain words.
const ROUTE_HELP: Record<string, string> = {
  "Mentions legal action": "Reviews that mention lawyers, lawsuits or injuries are never drafted by AI. Reply yourself, or contact the customer directly.",
  "Possible prompt injection": "This review contains instructions aimed at the AI. To be safe, no draft was written.",
  "Offensive language": "The review contains offensive language, so a person should decide how to answer.",
  "Low rating: answered by a person": "Your AI settings send reviews with this rating to a person. Change that under AI assistant.",
  "Draft held back: offered money": "The draft promised money back, which only a person may offer. Edit it or write a new reply.",
  "Publishing to Google failed": "Google didn't accept the reply. Check the connection under Locations, then publish again.",
};

export function ReviewCard({
  review,
  highlighted = false,
  stacked = false,
}: {
  review: Review;
  highlighted?: boolean;
  /** One column: review above reply, for narrow detail panes. */
  stacked?: boolean;
}) {
  const { locations } = useDashboard();
  const [showTranslation, setShowTranslation] = useState(true);
  const translated = !!review.translation;
  return (
    <Panel
      id={`review-${review.id}`}
      className={cx(
        "grid scroll-mt-28 overflow-hidden",
        !stacked && "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]",
        highlighted && "ring-2 ring-brand/60",
      )}
    >
      <div className="p-5 sm:p-6">
        <div className="flex gap-3">
          <Avatar name={review.author} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="font-medium">{review.author}</span>
              <span className="flex items-center gap-1 text-[13px] text-ink/45">
                <Icon name="clock" className="size-3.5" />
                <RelativeTime at={review.createdAt} />
              </span>
            </div>
            <p className="flex items-center gap-1 text-[13px] text-ink/45">
              <Icon name="pin" className="size-3.5" />
              {locationName(locations, review.locationId)}
              <span aria-hidden>·</span>
              {languageName(review.language)}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <Stars value={review.rating} />
        </div>
        {review.text ? (
          <>
            <p className="mt-2.5 text-[15px] leading-relaxed whitespace-pre-line text-ink/85">
              {translated && showTranslation ? review.translation : review.text}
            </p>
            {translated && (
              <button
                type="button"
                onClick={() => setShowTranslation((s) => !s)}
                className="mt-1.5 inline-flex items-center gap-1 text-[13px] text-brand hover:underline"
              >
                <Icon name="globe" className="size-3.5" />
                {showTranslation ? `Translated from ${languageName(review.language)} · show original` : "Show English translation"}
              </button>
            )}
          </>
        ) : (
          <p className="mt-2.5 text-[15px] text-ink/40 italic">Rating only, no written review.</p>
        )}
        <div className="mt-4 flex flex-wrap gap-1.5">
          <StatusBadge status={review.status} />
          <SentimentBadge sentiment={review.sentiment} />
          {review.topics.map((t) => (
            <span key={t} className="rounded-full border border-ink/10 px-2.5 py-0.5 text-[13px] text-ink/55">
              {t}
            </span>
          ))}
        </div>
      </div>
      <div className={cx("border-t border-ink/6 bg-subtle/70 p-5 sm:p-6", !stacked && "lg:border-t-0 lg:border-l")}>
        <ReplyPane review={review} />
      </div>
    </Panel>
  );
}

function ReplyPane({ review }: { review: Review }) {
  switch (review.status) {
    case "processing":
      return (
        <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 text-center">
          <span className="relative grid size-11 place-items-center rounded-2xl bg-brand/12 text-brand">
            <Icon name="sparkle" className="size-5 motion-safe:animate-pulse" />
          </span>
          <p className="font-medium">AI is drafting a reply…</p>
          <p className="max-w-xs text-sm text-ink/45">Usually ready within a minute. You&apos;ll see it here.</p>
        </div>
      );
    case "drafted":
      return review.draft ? (
        <DraftEditor key={`${review.draft.id}:${review.draft.text}`} review={review} />
      ) : (
        <ManualReply review={review} />
      );
    case "needs_manual":
      return <ManualReply key={review.id} review={review} />;
    case "published":
      return <PublishedReply review={review} />;
    case "skipped":
    case "no_reply":
      return <NoReply review={review} />;
  }
}

function ReplyTextarea({
  value,
  onChange,
  placeholder,
  readOnly,
  onSubmit,
  submitLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  /** Runs on ⌘/Ctrl + Enter. Leave out where the reader can't publish. */
  onSubmit?: () => void;
  submitLabel?: string;
}) {
  const canSubmit = !!onSubmit && !readOnly;
  return (
    <div className="well rounded-2xl focus-within:border-brand/50 focus-within:ring-4 focus-within:ring-brand/12">
      <textarea
        aria-label="Reply text"
        value={value}
        readOnly={readOnly}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (!canSubmit || e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing) return;
          e.preventDefault();
          onSubmit();
        }}
        aria-keyshortcuts={canSubmit ? "Meta+Enter Control+Enter" : undefined}
        placeholder={placeholder}
        rows={6}
        maxLength={4096}
        className="block w-full resize-y rounded-2xl bg-transparent px-4 py-3 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink/30"
      />
      <div className="flex items-center justify-between border-t border-ink/6 px-4 py-2 text-[12px] text-ink/40">
        <span>{wordCount(value)} words</span>
        <span className="flex items-center gap-3">
          {canSubmit && (
            <span className="hidden items-center gap-1 sm:flex">
              <kbd className="rounded border border-ink/12 bg-surface px-1 font-sans text-[11px] text-ink/50">
                <ModKey />
              </kbd>
              <kbd className="rounded border border-ink/12 bg-surface px-1 font-sans text-[11px] text-ink/50">Enter</kbd>
              <span>{submitLabel ?? "to publish"}</span>
            </span>
          )}
          <span>{value.length} / 4096</span>
        </span>
      </div>
    </div>
  );
}

/** Shows ⌘ on Apple devices and Ctrl elsewhere (Ctrl during server render). */
const noopSubscribe = () => () => {};
function ModKey() {
  const mac = useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    () => false,
  );
  return <>{mac ? "⌘" : "Ctrl"}</>;
}

/**
 * While a reply has unsaved text, asks the browser to confirm before the tab
 * is closed or reloaded, so a half-written reply isn't lost by accident.
 */
function useWarnBeforeLeaving(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ""; // older browsers need this to show the prompt
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [active]);
}

type Busy = "regen" | "publish" | "save" | "skip" | null;

function DraftEditor({ review }: { review: Review }) {
  const { approve, regenerate, skip, saveDraft, canEdit, canPublish } = useDashboard();
  const draft = review.draft!;
  const [text, setText] = useState(draft.text);
  const [busy, setBusy] = useState<Busy>(null);
  const changed = text.trim() !== draft.text.trim();
  useWarnBeforeLeaving(canEdit && changed && busy === null);
  const edited = text.trim() !== draft.generated.trim();
  const conf = CONFIDENCE[draft.confidence];
  const run = async (kind: Busy, fn: () => Promise<boolean>) => {
    setBusy(kind);
    const ok = await fn();
    if (!ok) setBusy(null);
  };
  const publish = () => {
    if (busy !== null || !text.trim()) return;
    run("publish", () => approve(draft.id, text));
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-brand">
          <Icon name="sparkle" className="size-4" />
          {draft.template ? "Template draft" : "AI draft"}
          {draft.version > 1 && <span className="text-ink/40">· version {draft.version}</span>}
          {edited && <span className="text-ink/40">· edited</span>}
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
      <ReplyTextarea
        value={text}
        onChange={setText}
        readOnly={!canEdit}
        onSubmit={canPublish ? () => publish() : undefined}
      />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        {canEdit ? (
          <div className="flex flex-wrap gap-1">
            <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => run("regen", () => regenerate(review.id))}>
              {busy === "regen" ? <Spinner /> : <Icon name="refresh" className="size-4" />}
              {busy === "regen" ? "Rewriting…" : "Regenerate"}
            </Button>
            {changed && (
              <Button variant="ghost" size="sm" icon="x" disabled={busy !== null} onClick={() => setText(draft.text)}>
                Undo edits
              </Button>
            )}
            <Button variant="ghost" size="sm" icon="skip" disabled={busy !== null} onClick={() => run("skip", () => skip(review.id))}>
              No reply needed
            </Button>
          </div>
        ) : (
          <span className="text-[13px] text-ink/45">Your role can read drafts but not change them.</span>
        )}
        <div className="flex gap-2">
          <CopyButton text={text} />
          {canEdit && changed && (
            <Button size="sm" disabled={busy !== null || !text.trim()} onClick={() => run("save", () => saveDraft(draft.id, text))}>
              {busy === "save" && <Spinner />}
              Save draft
            </Button>
          )}
          {canPublish && (
            <Button variant="primary" size="sm" disabled={busy !== null || !text.trim()} onClick={publish}>
              {busy === "publish" ? <Spinner /> : <Icon name="check" className="size-4" />}
              Approve &amp; publish
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function ManualReply({ review }: { review: Review }) {
  const { replyManually, regenerate, skip, canEdit, canPublish } = useDashboard();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  useWarnBeforeLeaving(canPublish && text.trim() !== "" && busy === null);
  const reason = review.routeReason ?? "Needs a person";
  const aiAllowed = reason !== "Mentions legal action";
  const run = async (kind: Busy, fn: () => Promise<boolean>) => {
    setBusy(kind);
    const ok = await fn();
    if (!ok) setBusy(null);
  };
  const publish = () => {
    if (busy !== null || !text.trim()) return;
    run("publish", () => replyManually(review.id, text));
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="rounded-2xl border border-warning/20 bg-warning/[0.07] p-3.5">
        <p className="flex items-center gap-2 text-sm font-medium text-warning">
          <Icon name="shield" className="size-4" />
          {reason}
        </p>
        <p className="mt-1 text-[13px] leading-relaxed text-ink/60">
          {ROUTE_HELP[reason] ?? "The AI didn't draft this one. Write the reply yourself."}
        </p>
      </div>
      <ReplyTextarea
        value={text}
        onChange={setText}
        readOnly={!canPublish}
        onSubmit={canPublish ? publish : undefined}
        placeholder={canPublish ? `Write your reply to ${review.author.split(" ")[0]}…` : "Only owners and managers can publish replies."}
      />
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
        {canEdit && (
          <div className="flex flex-wrap gap-1">
            {aiAllowed && (
              <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => run("regen", () => regenerate(review.id))}>
                {busy === "regen" ? <Spinner /> : <Icon name="sparkle" className="size-4" />}
                {busy === "regen" ? "Drafting…" : "Draft with AI anyway"}
              </Button>
            )}
            <Button variant="ghost" size="sm" icon="skip" disabled={busy !== null} onClick={() => run("skip", () => skip(review.id))}>
              No reply needed
            </Button>
          </div>
        )}
        {canPublish && (
          <Button variant="primary" size="sm" disabled={busy !== null || !text.trim()} onClick={publish}>
            {busy === "publish" ? <Spinner /> : <Icon name="check" className="size-4" />}
            Publish reply
          </Button>
        )}
      </div>
    </div>
  );
}

function NoReply({ review }: { review: Review }) {
  const { regenerate, canEdit } = useDashboard();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex h-full min-h-36 flex-col items-center justify-center gap-2 text-center text-sm text-ink/45">
      <Icon name={review.status === "skipped" ? "skip" : "clock"} className="size-5" />
      {review.status === "skipped" ? "Marked as not needing a reply." : "This review was never answered."}
      {canEdit && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-1"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            if (!(await regenerate(review.id))) setBusy(false);
          }}
        >
          {busy ? <Spinner /> : <Icon name="sparkle" className="size-4" />}
          Draft a reply now
        </Button>
      )}
    </div>
  );
}

/** Copies a reply to the clipboard, for pasting it somewhere else. */
function CopyButton({ text }: { text: string }) {
  const { toast } = useDashboard();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const value = text.trim();
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      ok = copyWithSelection(value);
    }
    if (!ok) {
      toast("Couldn't copy. Select the text and copy it by hand.", "error");
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={!text.trim()}
      onClick={copy}
      aria-label={copied ? "Reply copied" : "Copy reply"}
      title="Copy reply"
    >
      <Icon name={copied ? "check" : "copy"} className={cx("size-4", copied && "text-success")} />
      <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
    </Button>
  );
}

/** Fallback for browsers that refuse the Clipboard API: copy through a hidden text field. */
function copyWithSelection(value: string) {
  const field = document.createElement("textarea");
  field.value = value;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.appendChild(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
  }
}

function PublishedReply({ review }: { review: Review }) {
  const reply = review.reply;
  if (!reply) {
    return <div className="flex h-full min-h-32 items-center justify-center text-sm text-ink/45">Reply approved, publishing to Google…</div>;
  }
  return (
    <div className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-sm font-medium text-success">
          <Icon name="check" className="size-4" />
          Published reply
        </span>
        <span className="flex items-center gap-1.5">
          <Badge tone={reply.source === "manual" ? "neutral" : "info"} icon={reply.source === "manual" ? "pencil" : "sparkle"}>
            {SOURCE_LABEL[reply.source]}
          </Badge>
          <CopyButton text={reply.text} />
        </span>
      </div>
      <p className="rounded-2xl border border-ink/6 bg-ink/[0.03] px-4 py-3 text-[15px] leading-relaxed whitespace-pre-line text-ink/80">
        {reply.text}
      </p>
      <p className="mt-auto text-[13px] text-ink/40">
        By {reply.by} · <RelativeTime at={reply.at} /> · replied {formatReplyDelay(reply.at - review.createdAt)} after the review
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
