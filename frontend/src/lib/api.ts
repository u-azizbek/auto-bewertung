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

export type Role = "owner" | "manager" | "agent" | "viewer";

// Mirrors CAN_PUBLISH / CAN_EDIT in backend/app/api/deps.py. The API enforces them; the UI
// only uses them to hide actions a user isn't allowed to take.
export const CAN_PUBLISH: Role[] = ["owner", "manager"];
export const CAN_EDIT: Role[] = ["owner", "manager", "agent"];

export interface Me {
  id: string;
  email: string;
  full_name: string | null;
  organizations: { id: string; name: string; role: Role; is_simulation: boolean }[];
  notifications: {
    weekly_summary: boolean;
    monthly_report: boolean;
    instant_negative: boolean;
    report_recipients: string[];
  };
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Location {
  id: string;
  organization_id: string;
  name: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!res.ok) throw new ApiError(res.status, `${res.status} ${await res.text()}`);
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<Me>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  signup: (body: { full_name: string; organization_name: string; email: string; password: string }) =>
    request<Me>("/auth/signup", { method: "POST", body: JSON.stringify(body) }),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  me: () => request<Me>("/auth/me"),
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
