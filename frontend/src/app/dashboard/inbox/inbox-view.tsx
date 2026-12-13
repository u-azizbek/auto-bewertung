"use client";

import { useEffect, useMemo, useState } from "react";

import { ReviewCard } from "@/components/dashboard/review-card";
import { locationName, useDashboard } from "@/components/dashboard/store";
import { Button, ButtonLink, EmptyState, PageHeader, Panel, SearchInput, Segmented, Select } from "@/components/dashboard/ui";
import type { DemoReview } from "@/lib/demo/data";
import { downloadCsv, formatDate, queueCounts } from "@/lib/demo/stats";

type Tab = "needs_reply" | "drafted" | "needs_manual" | "published" | "all";
const TABS: Tab[] = ["needs_reply", "drafted", "needs_manual", "published", "all"];
const PAGE = 12;

const matchesTab = (r: DemoReview, tab: Tab) =>
  tab === "all"
    ? true
    : tab === "needs_reply"
      ? r.status === "drafted" || r.status === "needs_manual" || r.status === "processing"
      : r.status === tab;

export function InboxView() {
  const { reviews, locations, locationId } = useDashboard();
  const [tab, setTab] = useState<Tab>("needs_reply");
  const [query, setQuery] = useState("");
  const [rating, setRating] = useState("all");
  const [language, setLanguage] = useState("all");
  const [sort, setSort] = useState("newest");
  const [limit, setLimit] = useState(PAGE);
  const [focusId, setFocusId] = useState<string | null>(null);

  // Deep links from alerts and the overview: ?review=<id> or ?filter=<tab>.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("review");
    const filter = params.get("filter") as Tab | null;
    const t = setTimeout(() => {
      if (id) {
        setTab("all");
        setFocusId(id);
        setLimit(200);
      } else if (filter && TABS.includes(filter)) {
        setTab(filter);
      }
    });
    return () => clearTimeout(t);
  }, []);

  // Bring the linked review into view once it has rendered.
  useEffect(() => {
    if (!focusId) return;
    const raf = requestAnimationFrame(() =>
      document.getElementById(`review-${focusId}`)?.scrollIntoView({ behavior: "smooth", block: "center" }),
    );
    return () => cancelAnimationFrame(raf);
  }, [focusId]);

  const q = queueCounts(reviews);
  const counts: Record<Tab, number> = {
    needs_reply: q.needsReply,
    drafted: q.drafted,
    needs_manual: q.manual,
    published: reviews.filter((r) => r.status === "published").length,
    all: reviews.length,
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = reviews.filter(
      (r) =>
        matchesTab(r, tab) &&
        (rating === "all" || r.rating === Number(rating)) &&
        (language === "all" || r.language === language) &&
        (!needle || r.text.toLowerCase().includes(needle) || r.author.toLowerCase().includes(needle)),
    );
    if (sort === "oldest") return [...list].reverse();
    if (sort === "lowest") return [...list].sort((a, b) => a.rating - b.rating || b.createdAt - a.createdAt);
    return list;
  }, [reviews, tab, query, rating, language, sort]);

  const exportCsv = () =>
    downloadCsv("reviews.csv", [
      ["Date", "Location", "Author", "Stars", "Language", "Review", "Status", "Reply"],
      ...filtered.map((r) => [
        formatDate(r.createdAt, true),
        locationName(locations, r.locationId),
        r.author,
        r.rating,
        r.language,
        r.text,
        r.status,
        r.reply?.text ?? "",
      ]),
    ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Review inbox"
        highlight={locationName(locations, locationId)}
        description="Read new reviews, check the AI's draft, and publish your reply to Google."
        actions={
          <>
            <Button icon="download" size="sm" onClick={exportCsv}>
              Export CSV
            </Button>
            {q.drafted > 0 && (
              <ButtonLink href="/dashboard/approvals" variant="primary" size="sm" icon="check">
                Approve drafts ({q.drafted})
              </ButtonLink>
            )}
          </>
        }
      />

      <Segmented
        label="Review status"
        value={tab}
        onChange={(t) => {
          setTab(t);
          setLimit(PAGE);
        }}
        options={[
          { value: "needs_reply", label: "Needs reply", count: counts.needs_reply },
          { value: "drafted", label: "Draft ready", count: counts.drafted },
          { value: "needs_manual", label: "Needs a person", count: counts.needs_manual },
          { value: "published", label: "Replied", count: counts.published },
          { value: "all", label: "All", count: counts.all },
        ]}
      />

      <Panel className="flex flex-wrap items-center gap-2 p-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search reviews or names" className="min-w-60 flex-1" />
        <Select
          label="Rating"
          icon="star"
          value={rating}
          onChange={setRating}
          options={[{ value: "all", label: "All ratings" }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` }))]}
        />
        <Select
          label="Language"
          icon="globe"
          value={language}
          onChange={setLanguage}
          options={[
            { value: "all", label: "All languages" },
            { value: "de", label: "German" },
            { value: "en", label: "English" },
          ]}
        />
        <Select
          label="Sort"
          value={sort}
          onChange={setSort}
          options={[
            { value: "newest", label: "Newest first" },
            { value: "oldest", label: "Oldest first" },
            { value: "lowest", label: "Lowest rating first" },
          ]}
        />
      </Panel>

      <p className="text-sm text-white/45" aria-live="polite">
        {filtered.length} {filtered.length === 1 ? "review" : "reviews"}
      </p>

      {filtered.length === 0 ? (
        <Panel>
          <EmptyState
            icon={tab === "needs_reply" ? "check" : "search"}
            title={tab === "needs_reply" ? "You're all caught up" : "No reviews match"}
            body={
              tab === "needs_reply"
                ? "Every review has a reply. New reviews show up here as soon as Google sends them."
                : "Try another filter or search term."
            }
          />
        </Panel>
      ) : (
        <div className="space-y-4">
          {filtered.slice(0, limit).map((r) => (
            <ReviewCard key={r.id} review={r} highlighted={r.id === focusId} />
          ))}
          {filtered.length > limit && (
            <div className="flex justify-center pt-2">
              <Button onClick={() => setLimit((l) => l + PAGE)}>Show more ({filtered.length - limit} left)</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
