"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  api,
  ApiError,
  CAN_EDIT,
  CAN_PUBLISH,
  type Location,
  type Me,
  type Review,
  type ReviewStatus,
  type Role,
} from "@/lib/api";

const FILTERS: { label: string; value?: ReviewStatus }[] = [
  { label: "All" },
  { label: "Drafted", value: "drafted" },
  { label: "Needs manual", value: "needs_manual" },
  { label: "Published", value: "published" },
];

export function LivePipeline() {
  const router = useRouter();
  const [filter, setFilter] = useState<ReviewStatus | undefined>();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The user's role for each location, via the location's organization.
  const roleAt = useMemo(() => {
    const byOrg = new Map(me?.organizations.map((o) => [o.id, o.role]));
    return new Map<string, Role | undefined>(
      locations.map((l) => [l.id, byOrg.get(l.organization_id)]),
    );
  }, [me, locations]);
  const can = (allowed: Role[], locationId: string) => {
    const role = roleAt.get(locationId);
    return role !== undefined && allowed.includes(role);
  };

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
    api.me().then(setMe).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <TestReviewForm
        locations={locations.filter((l) => can(CAN_EDIT, l.id))}
        onCreated={refresh}
      />
      <div className="flex gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            onClick={() => setFilter(f.value)}
            className={`rounded-full px-3 py-1 text-sm border ${
              filter === f.value ? "bg-sky text-deep" : "border-white/15"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      {error && <p className="text-red-300 text-sm">API error: {error}</p>}
      <ul className="space-y-4">
        {reviews.map((r) => (
          // Keyed by draft so the editor resets when a new draft arrives.
          <ReviewCard
            key={`${r.id}:${r.drafts.at(-1)?.id ?? ""}`}
            review={r}
            canPublish={can(CAN_PUBLISH, r.location_id)}
            onChange={refresh}
          />
        ))}
        {reviews.length === 0 && !error && (
          <p className="text-white/50 text-sm">No reviews yet.</p>
        )}
      </ul>
    </div>
  );
}

function ReviewCard({
  review,
  canPublish,
  onChange,
}: {
  review: Review;
  canPublish: boolean;
  onChange: () => void;
}) {
  const draft = review.drafts.at(-1);
  const [text, setText] = useState(draft?.final_text ?? draft?.generated_text ?? "");
  const [busy, setBusy] = useState(false);
  const [approveError, setApproveError] = useState<string | null>(null);

  return (
    <li className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-3">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">
          {"★".repeat(review.star_rating)}
          {"☆".repeat(5 - review.star_rating)} · {review.reviewer_display_name ?? "Anonymous"}
        </span>
        <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-white/70">
          {review.status}
          {review.route_reason ? ` · ${review.route_reason}` : ""}
        </span>
      </div>
      <p>{review.comment}</p>
      {review.topics.length > 0 && (
        <p className="text-xs text-white/50">
          sentiment {review.sentiment?.toFixed(2)} · {review.topics.join(", ")}
        </p>
      )}
      {draft && (
        <div className="space-y-2">
          <textarea
            className="w-full rounded border border-white/15 p-2 text-sm bg-white/5 text-white"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={draft.status !== "pending" || !canPublish}
          />
          <div className="flex items-center justify-between text-xs text-white/50">
            <span>
              {draft.model} · {draft.latency_ms} ms · confidence {draft.confidence?.toFixed(2)}
              {draft.guardrail_flags.length > 0 && ` · flags: ${draft.guardrail_flags.join(", ")}`}
            </span>
            {draft.status === "pending" && canPublish && (
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setApproveError(null);
                  try {
                    await api.approve(draft.id, text);
                    onChange();
                  } catch (e) {
                    setApproveError(
                      e instanceof ApiError && e.status === 403
                        ? "Only owners and managers can approve replies."
                        : "Couldn't approve this reply. Try again.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded bg-foreground px-3 py-1 text-background disabled:opacity-50"
              >
                Approve & publish
              </button>
            )}
            {draft.status === "pending" && !canPublish && (
              <span>Waiting for an owner or manager to approve</span>
            )}
          </div>
          {approveError && (
            <p role="alert" className="text-sm text-red-300">
              {approveError}
            </p>
          )}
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
      className="flex flex-wrap gap-2 items-end rounded-2xl border border-dashed border-white/15 p-4"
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
          className="mt-1 w-full rounded border border-white/15 p-2 bg-white/5 text-white"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Die Brötchen waren super, aber die Schlange war lang…"
          required
        />
      </label>
      <select
        className="rounded border border-white/15 p-2 bg-white/5 text-white"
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
