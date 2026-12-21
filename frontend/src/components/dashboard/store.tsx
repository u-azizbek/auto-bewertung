"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { api, ApiError, CAN_EDIT, CAN_PUBLISH, type Me } from "@/lib/api";
import {
  apiFetch,
  query,
  send,
  type AiSettings,
  type Alert,
  type AlertRules,
  type LocationStats,
  type Organization,
  type ReviewPage,
} from "@/lib/dashboard-api";
import { browserTimeZone } from "@/lib/format";

export type ToastTone = "success" | "info" | "error";
interface Toast {
  id: number;
  tone: ToastTone;
  text: string;
}

type Counts = ReviewPage["counts"];
const NO_COUNTS: Counts = { needs_reply: 0, drafted: 0, needs_manual: 0, published: 0, no_reply: 0, all: 0 };
const ORG_KEY = "ab:organization";

interface Store {
  me: Me | null;
  org: Organization | null;
  orgId: string | null;
  setOrgId: (id: string) => void;
  locations: LocationStats[];
  locationId: string; // "all" or a location id
  setLocationId: (id: string) => void;
  /** Review counts per inbox tab for the selected scope. */
  counts: Counts;
  alerts: Alert[];
  canEdit: boolean;
  canPublish: boolean;
  /** Increments after every change, so pages reload their data. */
  revision: number;
  refresh: () => void;
  /** Query string for the current organization, location and time zone. */
  scope: (extra?: Record<string, string | number | null | undefined>, allLocations?: boolean) => string;
  toasts: Toast[];
  toast: (text: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
  /** Runs an API call, shows a toast, and refreshes the pages. Returns false on failure. */
  act: (fn: () => Promise<unknown>, success?: string) => Promise<boolean>;
  approve: (draftId: string, text: string) => Promise<boolean>;
  approveMany: (draftIds: string[]) => Promise<boolean>;
  replyManually: (reviewId: string, text: string) => Promise<boolean>;
  skip: (reviewId: string) => Promise<boolean>;
  saveDraft: (draftId: string, text: string) => Promise<boolean>;
  regenerate: (reviewId: string) => Promise<boolean>;
  syncReviews: () => Promise<void>;
  setAlertRead: (id: string, read: boolean) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
  saveSettings: (s: AiSettings) => Promise<boolean>;
  saveAlertRules: (r: AlertRules) => Promise<boolean>;
  updateLocation: (id: string, patch: Partial<Pick<LocationStats, "name" | "city" | "address" | "persona_key" | "auto_publish_enabled">>) => Promise<boolean>;
  addLocation: (input: { name: string; city: string; address: string; persona_key: string }) => Promise<boolean>;
  updateMe: (patch: { full_name?: string; notifications?: Me["notifications"] }) => Promise<boolean>;
  logOut: () => Promise<void>;
}

const DashboardContext = createContext<Store | null>(null);

export function useDashboard(): Store {
  const store = use(DashboardContext);
  if (!store) throw new Error("useDashboard must be used inside <DashboardProvider>");
  return store;
}

export function locationName(locations: { id: string; name: string }[], id: string) {
  return locations.find((l) => l.id === id)?.name ?? "All locations";
}

/**
 * Loads `path` and reloads it when the path or the store's revision changes. Keeps the previous
 * data while reloading, so charts don't flash. `path` null means "not ready yet".
 */
export function useApi<T>(path: string | null): { data: T | null; error: string | null; loading: boolean } {
  const { revision } = useDashboard();
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null }>({
    key: null,
    data: null,
    error: null,
  });
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    apiFetch<T>(path).then(
      (data) => !cancelled && setState({ key: `${path}#${revision}`, data, error: null }),
      (e) => !cancelled && setState((s) => ({ key: `${path}#${revision}`, data: s.data, error: e instanceof Error ? e.message : "Failed" })),
    );
    return () => {
      cancelled = true;
    };
  }, [path, revision]);
  return { data: state.data, error: state.error, loading: state.key !== `${path}#${revision}` };
}

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [orgId, setOrgIdState] = useState<string | null>(null);
  const [org, setOrg] = useState<Organization | null>(null);
  const [locations, setLocations] = useState<LocationStats[]>([]);
  const [locationId, setLocationId] = useState("all");
  const [counts, setCounts] = useState<Counts>(NO_COUNTS);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [revision, setRevision] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const tz = useMemo(() => browserTimeZone(), []);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (text: string, tone: ToastTone = "success") => {
      const id = ++toastId.current;
      setToasts((t) => [...t.slice(-3), { id, tone, text }]);
      setTimeout(() => dismissToast(id), 4200);
    },
    [dismissToast],
  );
  const refresh = useCallback(() => setRevision((r) => r + 1), []);

  // Who is signed in, and which organization to show (remembered per browser).
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = (attempt: number) =>
      api.me().then(
        (m) => {
          if (cancelled) return;
          setMe(m);
          const saved = window.localStorage.getItem(ORG_KEY);
          const pick = m.organizations.find((o) => o.id === saved) ?? m.organizations[0];
          setOrgIdState(pick?.id ?? null);
        },
        (e) => {
          if (cancelled) return;
          if (e instanceof ApiError && e.status === 401) {
            router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          } else if (attempt < 5) {
            // The server may be restarting or briefly unreachable: try again shortly.
            timer = setTimeout(() => load(attempt + 1), 1000 * 2 ** attempt);
          } else {
            toast("Can't reach the server. Check your connection and reload the page.", "error");
          }
        },
      );
    load(0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [router, toast]);

  const setOrgId = useCallback((id: string) => {
    window.localStorage.setItem(ORG_KEY, id);
    setOrgIdState(id);
    setLocationId("all");
  }, []);

  const scope = useCallback(
    (extra: Record<string, string | number | null | undefined> = {}, allLocations = false) =>
      query({
        organization_id: orgId,
        location_id: allLocations || locationId === "all" ? null : locationId,
        tz,
        ...extra,
      }),
    [orgId, locationId, tz],
  );

  // Organization-wide data: settings, locations, alerts.
  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    Promise.all([
      apiFetch<Organization>(`/organizations/${orgId}`),
      apiFetch<LocationStats[]>(`/locations/stats${query({ organization_id: orgId, tz })}`),
      apiFetch<Alert[]>(`/alerts${query({ organization_id: orgId })}`),
    ]).then(
      ([o, locs, al]) => {
        if (cancelled) return;
        setOrg(o);
        setLocations(locs);
        setAlerts(al);
      },
      () => !cancelled && toast("Couldn't load your organization. Try reloading the page.", "error"),
    );
    return () => {
      cancelled = true;
    };
  }, [orgId, tz, revision, toast]);

  // Inbox counts for the selected location.
  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    apiFetch<ReviewPage>(`/reviews${scope({ limit: 1 })}`).then(
      (page) => !cancelled && setCounts(page.counts),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [orgId, scope, revision]);

  const store = useMemo<Store>(() => {
    const role = org?.role ?? me?.organizations.find((o) => o.id === orgId)?.role;
    const act = async (fn: () => Promise<unknown>, success?: string) => {
      try {
        await fn();
        if (success) toast(success);
        refresh();
        return true;
      } catch (e) {
        toast(e instanceof ApiError && e.message && !/^\d+$/.test(e.message) ? e.message : "Something went wrong. Try again.", "error");
        return false;
      }
    };
    const published = org?.is_simulation ? "Reply published (simulation: not sent to Google)" : "Reply published to Google";
    return {
      me,
      org,
      orgId,
      setOrgId,
      locations,
      locationId,
      setLocationId,
      counts,
      alerts,
      canEdit: !!role && CAN_EDIT.includes(role),
      canPublish: !!role && CAN_PUBLISH.includes(role),
      revision,
      refresh,
      scope,
      toasts,
      toast,
      dismissToast,
      act,
      approve: (draftId, text) => act(() => send("POST", `/reviews/drafts/${draftId}/approve`, { final_text: text }), published),
      approveMany: (ids) =>
        act(
          () => send("POST", "/reviews/drafts/approve", { draft_ids: ids }),
          `${ids.length} ${ids.length === 1 ? "reply" : "replies"} published`,
        ),
      replyManually: (id, text) => act(() => send("POST", `/reviews/${id}/reply`, { text }), published),
      skip: (id) => act(() => send("POST", `/reviews/${id}/skip`), "Marked as not needing a reply"),
      saveDraft: (draftId, text) => act(() => send("PATCH", `/reviews/drafts/${draftId}`, { text }), "Draft saved"),
      regenerate: (id) => act(() => send("POST", `/reviews/${id}/regenerate`)),
      syncReviews: async () => {
        if (!orgId) return;
        if (org?.is_simulation) {
          refresh();
          toast("Simulation data is loaded from the dataset, not from Google. Numbers refreshed.", "info");
          return;
        }
        await act(() => send("POST", `/organizations/${orgId}/sync`), "Checking Google for new reviews…");
      },
      setAlertRead: async (id, read) => {
        setAlerts((list) => list.map((a) => (a.id === id ? { ...a, read } : a)));
        await send("POST", `/alerts/${id}/read`, { read }).catch(() => refresh());
      },
      markAllAlertsRead: async () => {
        setAlerts((list) => list.map((a) => ({ ...a, read: true })));
        await send("POST", `/alerts/read-all${query({ organization_id: orgId })}`).catch(() => refresh());
      },
      saveSettings: (s) => act(() => send("PUT", `/organizations/${orgId}/ai-settings`, s), "AI settings saved"),
      saveAlertRules: (r) => act(() => send("PUT", `/organizations/${orgId}/alert-rules`, r), "Alert rules saved"),
      updateLocation: (id, patch) => act(() => send("PATCH", `/locations/${id}`, patch), "Location updated"),
      addLocation: (input) =>
        act(() => send("POST", "/locations", { ...input, organization_id: orgId, default_language: "en" }), `${input.name} added`),
      updateMe: async (patch) => {
        try {
          setMe(await send<Me>("PATCH", "/auth/me", patch));
          toast("Saved");
          return true;
        } catch {
          toast("Couldn't save. Try again.", "error");
          return false;
        }
      },
      logOut: async () => {
        await api.logout().catch(() => {});
        router.replace("/login");
      },
    };
  }, [me, org, orgId, setOrgId, locations, locationId, counts, alerts, revision, refresh, scope, toasts, toast, dismissToast, router]);

  return <DashboardContext value={store}>{children}</DashboardContext>;
}
