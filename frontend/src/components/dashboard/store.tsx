"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { api, ApiError, type Me } from "@/lib/api";
import {
  INITIAL_ALERTS,
  INITIAL_REVIEWS,
  LOCATIONS,
  NOW,
  type DemoAlert,
  type DemoLocation,
  type DemoReview,
} from "@/lib/demo/data";
import { composeReply, DEFAULT_SETTINGS, type AiSettings } from "@/lib/demo/reply-composer";

export type ToastTone = "success" | "info" | "error";
interface Toast {
  id: number;
  tone: ToastTone;
  text: string;
}

interface Store {
  me: Me | null;
  locations: DemoLocation[];
  locationId: string; // "all" or a location id
  setLocationId: (id: string) => void;
  /** Reviews for the selected location (or all of them). */
  reviews: DemoReview[];
  allReviews: DemoReview[];
  alerts: DemoAlert[];
  settings: AiSettings;
  toasts: Toast[];
  toast: (text: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
  approve: (id: string, text: string) => void;
  replyManually: (id: string, text: string) => void;
  skip: (id: string) => void;
  saveDraft: (id: string, text: string) => void;
  regenerate: (id: string) => void;
  syncReviews: () => Promise<void>;
  setAlertRead: (id: string, read: boolean) => void;
  markAllAlertsRead: () => void;
  saveSettings: (s: AiSettings) => void;
  updateLocation: (id: string, patch: Partial<DemoLocation>) => void;
  addLocation: (loc: DemoLocation) => void;
  logOut: () => Promise<void>;
}

const DashboardContext = createContext<Store | null>(null);

export function useDashboard(): Store {
  const store = use(DashboardContext);
  if (!store) throw new Error("useDashboard must be used inside <DashboardProvider>");
  return store;
}

export function locationName(locations: DemoLocation[], id: string) {
  return locations.find((l) => l.id === id)?.name ?? "All locations";
}

export function DashboardProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [locations, setLocations] = useState(LOCATIONS);
  const [locationId, setLocationId] = useState("all");
  const [allReviews, setReviews] = useState(INITIAL_REVIEWS);
  const [alerts, setAlerts] = useState(INITIAL_ALERTS);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  // The session is real even though the review data is not yet.
  useEffect(() => {
    api.me().then(setMe, (e) => {
      if (e instanceof ApiError && e.status === 401) {
        router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
      }
    });
  }, [router]);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (text: string, tone: ToastTone = "success") => {
      const id = ++toastId.current;
      setToasts((t) => [...t.slice(-3), { id, tone, text }]);
      setTimeout(() => dismissToast(id), 4200);
    },
    [dismissToast],
  );

  const patchReview = useCallback(
    (id: string, fn: (r: DemoReview) => DemoReview) =>
      setReviews((list) => list.map((r) => (r.id === id ? fn(r) : r))),
    [],
  );

  // Simulate the pipeline finishing a draft for reviews still being processed.
  const draftPending = useCallback(() => {
    let finished = 0;
    setReviews((list) =>
      list.map((r) => {
        if (r.status !== "processing") return r;
        finished++;
        return {
          ...r,
          status: "drafted",
          draft: { text: composeReply(r, settings, 0), confidence: "high", flags: [], version: 1 },
        };
      }),
    );
    return finished;
  }, [settings]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (draftPending() > 0) toast("A new AI draft is ready for review", "info");
    }, 8000);
    return () => clearTimeout(t);
    // Run once per visit; later drafts arrive through "Sync reviews".
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const store = useMemo<Store>(() => {
    const reviews = locationId === "all" ? allReviews : allReviews.filter((r) => r.locationId === locationId);
    const by = me?.full_name ?? me?.email ?? "Demo Owner";
    return {
      me,
      locations,
      locationId,
      setLocationId,
      reviews,
      allReviews,
      alerts,
      settings,
      toasts,
      toast,
      dismissToast,
      approve: (id, text) => {
        patchReview(id, (r) => ({
          ...r,
          status: "published",
          reply: { text, at: NOW, by, source: r.draft && text.trim() === r.draft.text.trim() ? "ai" : "ai_edited" },
        }));
        toast("Reply published to Google");
      },
      replyManually: (id, text) => {
        patchReview(id, (r) => ({ ...r, status: "published", reply: { text, at: NOW, by, source: "manual" } }));
        toast("Reply published to Google");
      },
      skip: (id) => {
        patchReview(id, (r) => ({ ...r, status: "skipped" }));
        toast("Review marked as not needing a reply", "info");
      },
      saveDraft: (id, text) => patchReview(id, (r) => (r.draft ? { ...r, draft: { ...r.draft, text } } : r)),
      regenerate: (id) =>
        patchReview(id, (r) => {
          const version = (r.draft?.version ?? 0) + 1;
          return {
            ...r,
            status: "drafted",
            routeReason: undefined,
            draft: {
              text: composeReply(r, settings, version),
              confidence: r.rating <= 2 ? "medium" : "high",
              flags: [],
              version,
            },
          };
        }),
      syncReviews: async () => {
        await new Promise((resolve) => setTimeout(resolve, 1400));
        const n = draftPending();
        toast(n ? `Synced. ${n} new draft${n > 1 ? "s" : ""} ready.` : "Synced. No new reviews since the last check.", "info");
      },
      setAlertRead: (id, read) => setAlerts((list) => list.map((a) => (a.id === id ? { ...a, read } : a))),
      markAllAlertsRead: () => setAlerts((list) => list.map((a) => ({ ...a, read: true }))),
      saveSettings: (s) => {
        setSettings(s);
        toast("AI settings saved");
      },
      updateLocation: (id, patch) => setLocations((list) => list.map((l) => (l.id === id ? { ...l, ...patch } : l))),
      addLocation: (loc) => setLocations((list) => [...list, loc]),
      logOut: async () => {
        await api.logout().catch(() => {});
        router.replace("/login");
      },
    };
  }, [me, locations, locationId, allReviews, alerts, settings, toasts, toast, dismissToast, patchReview, draftPending, router]);

  return <DashboardContext value={store}>{children}</DashboardContext>;
}
