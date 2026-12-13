"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Icon, Stars } from "@/components/dashboard/icons";
import { useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, Modal, PageHeader, Panel, Select, Spinner, Toggle } from "@/components/dashboard/ui";
import { PERSONA_LABEL, type PersonaKey } from "@/lib/demo/data";
import { averageRating, queueCounts, summarize } from "@/lib/demo/stats";

// Profiles the demo Google account could import.
const AVAILABLE = [
  { id: "eppendorf", name: "Bäckerei Eppendorf", city: "Hamburg", address: "Eppendorfer Landstraße 77, 20249 Hamburg" },
  { id: "prenzlberg", name: "Bäckerei Prenzlauer Berg", city: "Berlin", address: "Kastanienallee 21, 10435 Berlin" },
];

function syncLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min ago`;
  const h = Math.round(minutes / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

export function LocationsView() {
  const router = useRouter();
  const { locations, allReviews, setLocationId, updateLocation, addLocation, toast } = useDashboard();
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // The top bar's "Add location" button links here with ?add=1.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("add") !== "1") return;
    const t = setTimeout(() => setAdding(true));
    window.history.replaceState(null, "", "/dashboard/locations");
    return () => clearTimeout(t);
  }, []);

  const importable = AVAILABLE.filter((a) => !locations.some((l) => l.id === a.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Locations"
        description="Each location is a Google Business Profile. Set its reply voice and whether replies may publish automatically."
        actions={
          <Button variant="sky" size="sm" icon="plus" onClick={() => setAdding(true)}>
            Add location
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        {locations.map((l) => {
          const list = allReviews.filter((r) => r.locationId === l.id);
          const s = summarize(list);
          const waiting = queueCounts(list).needsReply;
          const rating = averageRating(list);
          return (
            <Panel key={l.id} className="flex flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-sky/30 to-sky/5 text-sky">
                    <Icon name="store" className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-lg font-medium">{l.name}</h2>
                    <p className="truncate text-sm text-white/45">{l.address}</p>
                  </div>
                </div>
                {l.connected ? (
                  <Badge tone="good" icon="check">
                    Connected
                  </Badge>
                ) : (
                  <Badge tone="critical" icon="alert">
                    Reconnect needed
                  </Badge>
                )}
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="well rounded-2xl px-3 py-2.5">
                  <dt className="text-[12px] text-white/45">Rating</dt>
                  <dd className="mt-1 flex items-center gap-1.5 font-semibold">
                    {list.length ? rating.toFixed(1) : "–"}
                    {list.length > 0 && <Stars value={rating} className="size-3" />}
                  </dd>
                </div>
                {[
                  ["Reviews", String(s.count)],
                  ["Replied", `${s.responseRate.toFixed(0)}%`],
                  ["Waiting", String(waiting)],
                ].map(([k, v]) => (
                  <div key={k} className="well rounded-2xl px-3 py-2.5">
                    <dt className="text-[12px] text-white/45">{k}</dt>
                    <dd className={cx("mt-1 font-semibold", k === "Waiting" && waiting > 0 && "text-[#ffb3c8]")}>{v}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 space-y-4 border-t border-white/6 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] font-medium text-white/90">Reply voice</p>
                    <p className="text-sm text-white/50">How the AI sounds for this location</p>
                  </div>
                  <Select
                    label={`Reply voice for ${l.name}`}
                    value={l.persona}
                    onChange={(v) => {
                      updateLocation(l.id, { persona: v as PersonaKey });
                      toast(`${l.name} now replies as “${PERSONA_LABEL[v as PersonaKey]}”`);
                    }}
                    options={Object.entries(PERSONA_LABEL).map(([value, label]) => ({ value, label }))}
                    className="w-48"
                  />
                </div>
                <Toggle
                  checked={l.autoPublish}
                  onChange={(v) => {
                    updateLocation(l.id, { autoPublish: v });
                    toast(v ? `Auto-publish on for ${l.name}` : `Auto-publish off for ${l.name}`, "info");
                  }}
                  label="Publish 5-star replies automatically"
                  description="Only high-confidence drafts that pass every safety check. Everything else still waits for approval."
                />
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
                <span className="flex items-center gap-1.5 text-[13px] text-white/40">
                  <Icon name="refresh" className="size-3.5" />
                  Last synced {syncLabel(l.lastSyncMinutes)}
                </span>
                <div className="flex gap-2">
                  {!l.connected && (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busy === l.id}
                      onClick={() => {
                        setBusy(l.id);
                        setTimeout(() => {
                          updateLocation(l.id, { connected: true, lastSyncMinutes: 0 });
                          setBusy(null);
                          toast(`${l.name} is connected again`);
                        }, 1200);
                      }}
                    >
                      {busy === l.id ? <Spinner /> : <Icon name="link" className="size-4" />}
                      Reconnect Google
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={() => {
                      setLocationId(l.id);
                      router.push("/dashboard/inbox");
                    }}
                  >
                    Open inbox
                    <Icon name="arrow" className="size-4" />
                  </Button>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      <Modal
        open={adding}
        onClose={() => {
          setAdding(false);
          setPicked(null);
        }}
        title="Add a location"
        description="Choose a Google Business Profile from your connected Google account."
        footer={
          <>
            <Button onClick={() => setAdding(false)}>Cancel</Button>
            <Button
              variant="sky"
              icon="plus"
              disabled={!picked || busy === "add"}
              onClick={() => {
                const p = AVAILABLE.find((a) => a.id === picked)!;
                setBusy("add");
                setTimeout(() => {
                  addLocation({ ...p, persona: "store_manager", autoPublish: false, connected: true, lastSyncMinutes: 0 });
                  setBusy(null);
                  setAdding(false);
                  setPicked(null);
                  toast(`${p.name} added. Reviews will appear after the first sync.`);
                }, 900);
              }}
            >
              Add location
            </Button>
          </>
        }
      >
        {importable.length ? (
          <ul role="radiogroup" aria-label="Google Business Profiles" className="space-y-2">
            {importable.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={picked === a.id}
                  onClick={() => setPicked(a.id)}
                  className={cx("well flex w-full items-center gap-3 rounded-2xl p-3.5 text-left transition", picked === a.id ? "border-sky/50 ring-4 ring-sky/12" : "hover:border-white/15")}
                >
                  <Icon name="pin" className="size-5 text-sky" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{a.name}</span>
                    <span className="block truncate text-sm text-white/45">{a.address}</span>
                  </span>
                  <span className={cx("grid size-5 place-items-center rounded-full border", picked === a.id ? "border-sky bg-sky text-deep" : "border-white/25")}>
                    {picked === a.id && <Icon name="check" className="size-3.5" />}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[15px] text-white/60">Every profile in this Google account is already added.</p>
        )}
        <p className="mt-4 flex items-start gap-2 text-[13px] text-white/45">
          <Icon name="info" className="mt-0.5 size-4 shrink-0" />
          Demo: in the live product this step opens Google sign-in, and lists the profiles you manage there.
        </p>
      </Modal>
    </div>
  );
}
