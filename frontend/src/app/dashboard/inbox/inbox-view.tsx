"use client";

import { useEffect, useMemo, useState } from "react";

import { Icon } from "@/components/dashboard/icons";
import { ReviewCard } from "@/components/dashboard/review-card";
import { locationName, useApi, useDashboard } from "@/components/dashboard/store";
import { Button, ButtonLink, EmptyState, ErrorNote, LoadingBlocks, PageHeader, Panel, SearchInput, Segmented, Select, Spinner } from "@/components/dashboard/ui";
import { apiFetch, toReview, type ApiReview, type ReviewPage } from "@/lib/dashboard-api";
import { download, formatNumber } from "@/lib/format";

type Tab = "needs_reply" | "drafted" | "needs_manual" | "published" | "no_reply" | "all";
const TABS: Tab[] = ["needs_reply", "drafted", "needs_manual", "published", "no_reply", "all"];
const PAGE = 15;

const LANGUAGES = [
  { value: "all", label: "All languages" },
  { value: "en", label: "English" },
  { value: "de", label: "German" },
  { value: "ja", label: "Japanese" },
  { value: "ko", label: "Korean" },
  { value: "zh", label: "Chinese" },
  { value: "es", label: "Spanish" },
];

/** Waits until typing pauses before searching. */
function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function InboxView() {
  const { locations, locationId, orgId, scope, counts, revision } = useDashboard();
  const [tab, setTab] = useState<Tab>("needs_reply");
  const [query, setQuery] = useState("");
  const [rating, setRating] = useState("all");
  const [language, setLanguage] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(0);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focused, setFocused] = useState<ApiReview | null>(null);
  const q = useDebounced(query);

  // Deep links from alerts and the overview: ?review=<id> or ?filter=<tab>.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("review");
    const filter = params.get("filter") as Tab | null;
    const t = setTimeout(() => {
      if (id) setFocusId(id);
      else if (filter && TABS.includes(filter)) setTab(filter);
    });
    return () => clearTimeout(t);
  }, []);

  // The linked review is shown on top, whatever the filters, and kept up to date.
  useEffect(() => {
    if (!focusId) return;
    let cancelled = false;
    apiFetch<ApiReview>(`/reviews/${focusId}`).then(
      (r) => !cancelled && setFocused(r),
      () => !cancelled && setFocusId(null),
    );
    return () => {
      cancelled = true;
    };
  }, [focusId, revision]);

  useEffect(() => {
    if (!focused) return;
    const raf = requestAnimationFrame(() =>
      document.getElementById(`review-${focused.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
    return () => cancelAnimationFrame(raf);
    // Scroll once when it first appears, not after every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focused?.id]);

  const filters = {
    tab,
    rating: rating === "all" ? null : rating,
    language: language === "all" ? null : language,
    q: q.trim() || null,
    sort,
  };
  const { data, error, loading } = useApi<ReviewPage>(orgId ? `/reviews${scope({ ...filters, limit: PAGE, offset: page * PAGE })}` : null);
  const reviews = useMemo(
    () => (data?.items ?? []).filter((r) => r.id !== focused?.id).map(toReview),
    [data, focused],
  );

  const resetPaging = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(0);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review inbox"
        highlight={locationName(locations, locationId)}
        description="Read new reviews, check the AI's draft, and publish your reply."
        actions={
          <>
            <Button icon="download" size="sm" onClick={() => download(`/api/v1/reviews/export.csv${scope(filters)}`)}>
              Export CSV
            </Button>
            {counts.drafted > 0 && (
              <ButtonLink href="/dashboard/approvals" variant="primary" size="sm" icon="check">
                Approve drafts ({counts.drafted})
              </ButtonLink>
            )}
          </>
        }
      />

      <Segmented
        label="Review status"
        value={tab}
        onChange={resetPaging(setTab)}
        options={[
          { value: "needs_reply", label: "Needs reply", count: counts.needs_reply },
          { value: "drafted", label: "Draft ready", count: counts.drafted },
          { value: "needs_manual", label: "Needs a person", count: counts.needs_manual },
          { value: "published", label: "Replied", count: counts.published },
          { value: "no_reply", label: "No reply", count: counts.no_reply },
          { value: "all", label: "All", count: counts.all },
        ]}
      />

      <Panel className="flex flex-wrap items-center gap-2 p-3">
        <SearchInput value={query} onChange={resetPaging(setQuery)} placeholder="Search reviews or names" className="min-w-60 flex-1" shortcut />
        <Select
          label="Rating"
          icon="star"
          value={rating}
          onChange={resetPaging(setRating)}
          options={[{ value: "all", label: "All ratings" }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` }))]}
        />
        <Select label="Language" icon="globe" value={language} onChange={resetPaging(setLanguage)} options={LANGUAGES} />
        <Select
          label="Sort"
          value={sort}
          onChange={resetPaging(setSort)}
          options={[
            { value: "newest", label: "Newest first" },
            { value: "oldest", label: "Oldest first" },
            { value: "lowest", label: "Lowest rating first" },
            { value: "highest", label: "Highest rating first" },
          ]}
        />
      </Panel>

      {focused && (
        <div className="space-y-2">
          <p className="flex items-center justify-between text-sm text-ink/45">
            <span>Linked review</span>
            <button
              type="button"
              className="text-brand hover:underline"
              onClick={() => {
                setFocusId(null);
                setFocused(null);
                window.history.replaceState(null, "", "/dashboard/inbox");
              }}
            >
              Close
            </button>
          </p>
          <ReviewCard review={toReview(focused)} highlighted />
        </div>
      )}

      {error && !data ? (
        <ErrorNote message={error} />
      ) : !data ? (
        <LoadingBlocks tiles={0} rows={3} />
      ) : (
        <>
          <p className="flex items-center gap-2 text-sm text-ink/45" aria-live="polite">
            {formatNumber(data.total)} {data.total === 1 ? "review" : "reviews"}
            {loading && <Spinner className="size-3.5" />}
          </p>
          {reviews.length === 0 ? (
            <Panel>
              <EmptyState
                icon={tab === "needs_reply" ? "check" : "search"}
                title={tab === "needs_reply" && !q && rating === "all" ? "You're all caught up" : "No reviews match"}
                body={
                  tab === "needs_reply" && !q && rating === "all"
                    ? "Every review has a reply. New reviews show up here as soon as they come in."
                    : "Try another filter or search term."
                }
              />
            </Panel>
          ) : (
            <div className="space-y-4">
              {reviews.map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
              {data.total > PAGE && (
                <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 pt-2 text-sm text-ink/55">
                  <span>
                    {formatNumber(page * PAGE + 1)}–{formatNumber(Math.min((page + 1) * PAGE, data.total))} of {formatNumber(data.total)}
                  </span>
                  <span className="flex gap-2">
                    <Button
                      size="sm"
                      icon="chevronLeft"
                      disabled={loading || page === 0}
                      onClick={() => {
                        setPage((n) => n - 1);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      disabled={loading || (page + 1) * PAGE >= data.total}
                      onClick={() => {
                        setPage((n) => n + 1);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    >
                      Next
                      <Icon name="chevronRight" className="size-4" />
                    </Button>
                  </span>
                </nav>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
