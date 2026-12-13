"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { api, ApiError, type Location, type Review, type ReviewStatus } from "@/lib/api";

const FILTERS: { label: string; value?: ReviewStatus }[] = [
  { label: "All" },
  { label: "Drafted", value: "drafted" },
  { label: "Needs manual", value: "needs_manual" },
  { label: "Published", value: "published" },
];

export function ReviewInbox() {
  const router = useRouter();
  const [filter, setFilter] = useState<ReviewStatus | undefined>();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Poll the inbox; the pipeline runs asynchronously in the worker.
  useEffect(() => {
    let cancelled = false;
    const tick = () =>
      api.reviews(filter).then(
        (data) => {
          if (cancelled) return;
          setReviews(data);
          setError(null);
        },
        (e) => {
          if (cancelled) return;
          // Session expired while the inbox was open: log in again, then come back.
          if (e instanceof ApiError && e.status === 401) router.replace("/login?next=/dashboard");
          else setError(String(e));
        },
      );
    tick();
    const t = setInterval(tick, 3000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [filter, refreshKey, router]);

  useEffect(() => {
    api.locations().then(setLocations).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <TestReviewForm locations={locations} onCreated={refresh} />
      <div className="flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            onClick={() => setFilter(f.value)}
            className={`rounded-full px-3 py-1 text-sm border ${
              filter === f.value ? "bg-foreground text-background" : "border-neutral-300"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {error && <p className="text-red-600 text-sm">API error: {error}</p>}
      <ul className="space-y-4">
        {reviews.map((r) => (
          // Keyed by draft so the editor resets when a new draft arrives.
          <ReviewCard key={`${r.id}:${r.drafts.at(-1)?.id ?? ""}`} review={r} onChange={refresh} />
        ))}
        {reviews.length === 0 && !error && (
          <p className="text-neutral-500 text-sm">No reviews yet.</p>
        )}
      </ul>
    </div>
  );
}

function ReviewCard({ review, onChange }: { review: Review; onChange: () => void }) {
  const draft = review.drafts.at(-1);
  const [text, setText] = useState(draft?.final_text ?? draft?.generated_text ?? "");
  const [busy, setBusy] = useState(false);

  return (
    <li className="rounded-lg border border-neutral-200 p-4 space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">
          {"★".repeat(review.star_rating)}
          {"☆".repeat(5 - review.star_rating)} · {review.reviewer_display_name ?? "Anonymous"}
        </span>
        <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
          {review.status}
          {review.route_reason ? ` · ${review.route_reason}` : ""}
        </span>
      </div>
      <p>{review.comment}</p>
      {review.topics.length > 0 && (
        <p className="text-xs text-neutral-500">
          sentiment {review.sentiment?.toFixed(2)} · {review.topics.join(", ")}
        </p>
      )}
      {draft && (
        <div className="space-y-2">
          <textarea
            className="w-full rounded border border-neutral-300 p-2 text-sm text-black"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={draft.status !== "pending"}
          />
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <span>
              {draft.model} · {draft.latency_ms} ms · confidence {draft.confidence?.toFixed(2)}
              {draft.guardrail_flags.length > 0 && ` · flags: ${draft.guardrail_flags.join(", ")}`}
            </span>
            {draft.status === "pending" && (
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  await api.approve(draft.id, text).finally(() => setBusy(false));
                  onChange();
                }}
                className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-50"
              >
                Approve & publish
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

function TestReviewForm({ locations, onCreated }: { locations: Location[]; onCreated: () => void }) {
  const [comment, setComment] = useState("");
  const [stars, setStars] = useState(5);

  if (locations.length === 0) return null;

  return (
    <form
      className="flex flex-wrap gap-2 items-end rounded-lg border border-dashed border-neutral-300 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        await api.createManualReview({
          location_id: locations[0].id,
          star_rating: stars,
          comment,
        });
        setComment("");
        onCreated();
      }}
    >
      <label className="flex-1 min-w-64 text-sm">
        Test review ({locations[0].name})
        <input
          className="mt-1 w-full rounded border border-neutral-300 p-2 text-black"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Die Brötchen waren super, aber die Schlange war lang…"
          required
        />
      </label>
      <select
        className="rounded border border-neutral-300 p-2 text-black"
        value={stars}
        onChange={(e) => setStars(Number(e.target.value))}
      >
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {n}★
          </option>
        ))}
      </select>
      <button className="rounded bg-foreground px-4 py-2 text-background">Send to pipeline</button>
    </form>
  );
}
