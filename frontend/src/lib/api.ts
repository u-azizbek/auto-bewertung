export type ReviewStatus =
  | "new"
  | "processing"
  | "needs_manual"
  | "drafted"
  | "approved"
  | "published"
  | "publish_failed"
  | "ignored";

export interface Draft {
  id: string;
  status: "pending" | "approved" | "rejected" | "published";
  generated_text: string;
  final_text: string | null;
  confidence: number | null;
  guardrail_flags: string[];
  model: string;
  latency_ms: number | null;
}

export interface Review {
  id: string;
  location_id: string;
  reviewer_display_name: string | null;
  star_rating: number;
  comment: string | null;
  language: string | null;
  status: ReviewStatus;
  route_reason: string | null;
  sentiment: number | null;
  topics: string[];
  review_created_at: string;
  drafts: Draft[];
}

export interface Location {
  id: string;
  name: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export const api = {
  reviews: (status?: ReviewStatus) =>
    request<Review[]>(`/reviews${status ? `?status=${status}` : ""}`),
  locations: () => request<Location[]>("/locations"),
  createManualReview: (body: {
    location_id: string;
    star_rating: number;
    comment: string;
    reviewer_display_name?: string;
  }) => request<Review>("/reviews/manual", { method: "POST", body: JSON.stringify(body) }),
  approve: (draftId: string, final_text: string) =>
    request(`/reviews/drafts/${draftId}/approve`, {
      method: "POST",
      body: JSON.stringify({ final_text, publish: true }),
    }),
};
