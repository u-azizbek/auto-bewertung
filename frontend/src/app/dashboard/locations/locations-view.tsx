"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Icon, Stars } from "@/components/dashboard/icons";
import { RelativeTime } from "@/components/dashboard/relative-time";
import { useDashboard } from "@/components/dashboard/store";
import { Badge, Button, cx, EmptyState, INPUT, Modal, PageHeader, Panel, Select, Toggle } from "@/components/dashboard/ui";
import { PERSONA_LABEL, type LocationStats, type PersonaKey } from "@/lib/dashboard-api";
import { formatNumber } from "@/lib/format";

export function LocationsView() {
  const router = useRouter();
  const { locations, setLocationId, updateLocation, addLocation, org, canPublish } = useDashboard();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<LocationStats | null>(null);
  const [form, setForm] = useState({ name: "", city: "", address: "", persona_key: "store_manager" });
  const [busy, setBusy] = useState<string | null>(null);
  const simulation = !!org?.is_simulation;

  // The top bar's "Add location" button links here with ?add=1.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("add") !== "1") return;
    const t = setTimeout(() => setAdding(true));
    window.history.replaceState(null, "", "/dashboard/locations");
    return () => clearTimeout(t);
  }, []);

  const openForm = (loc: LocationStats | null) => {
    setForm(
      loc
        ? { name: loc.name, city: loc.city ?? "", address: loc.address ?? "", persona_key: loc.persona_key }
        : { name: "", city: "", address: "", persona_key: "store_manager" },
    );
    if (loc) setEditing(loc);
    else setAdding(true);
  };
  const closeForm = () => {
    setAdding(false);
    setEditing(null);
  };
  const submit = async () => {
    setBusy("form");
    const ok = editing
      ? await updateLocation(editing.id, { name: form.name.trim(), city: form.city.trim(), address: form.address.trim() })
      : await addLocation({ ...form, name: form.name.trim() });
    setBusy(null);
    if (ok) closeForm();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Locations"
        description="Each location is a Google Business Profile. Set its reply voice and whether replies may publish automatically."
        actions={
          canPublish && (
            <Button variant="brand" size="sm" icon="plus" onClick={() => openForm(null)}>
              Add location
            </Button>
          )
        }
      />

      {org && locations.length === 0 && (
        <Panel>
          <EmptyState
            icon="store"
            title="No locations yet"
            body="Add your first location, then connect it to its Google Business Profile so reviews flow in."
          />
        </Panel>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {locations.map((l) => {
          const waiting = l.waiting;
          const rating = l.avg_rating ?? 0;
          return (
            <Panel key={l.id} className="flex flex-col p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 gap-3">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-linear-to-br from-brand/30 to-brand/5 text-brand">
                    <Icon name="store" className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-lg font-medium">{l.name}</h2>
                    <p className="truncate text-sm text-ink/45">{[l.address, l.city].filter(Boolean).join(", ") || "No address yet"}</p>
                  </div>
                </div>
                {simulation ? (
                  <Badge tone="info" icon="sparkle">
                    Simulation
                  </Badge>
                ) : l.connected ? (
                  <Badge tone="good" icon="check">
                    Connected
                  </Badge>
                ) : (
                  <Badge tone="warning" icon="link">
                    Not connected
                  </Badge>
                )}
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-3 2xl:grid-cols-4">
                <div className="well rounded-2xl px-3 py-2.5">
                  <dt className="text-[12px] text-ink/45">Rating</dt>
                  <dd className="mt-1 flex flex-wrap items-center gap-x-1.5 font-semibold">
                    {l.review_count ? rating.toFixed(2) : "–"}
                    {l.review_count > 0 && <Stars value={rating} className="size-3" />}
                  </dd>
                </div>
                {[
                  ["Reviews", formatNumber(l.review_count)],
                  ["Replied (30 days)", `${l.response_rate_30d.toFixed(0)}%`],
                  ["Waiting", String(waiting)],
                ].map(([k, v]) => (
                  <div key={k} className="well rounded-2xl px-3 py-2.5">
                    <dt className="text-[12px] text-ink/45">{k}</dt>
                    <dd className={cx("mt-1 font-semibold", k === "Waiting" && waiting > 0 && "text-brand-ink")}>{v}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-5 space-y-4 border-t border-ink/6 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[15px] font-medium text-ink/90">Reply voice</p>
                    <p className="text-sm text-ink/50">How the AI sounds for this location</p>
                  </div>
                  <Select
                    label={`Reply voice for ${l.name}`}
                    value={l.persona_key}
                    disabled={!canPublish}
                    onChange={(v) => updateLocation(l.id, { persona_key: v as PersonaKey })}
                    options={Object.entries(PERSONA_LABEL).map(([value, label]) => ({ value, label }))}
                    className="w-48"
                  />
                </div>
                <Toggle
                  checked={l.auto_publish_enabled}
                  disabled={!canPublish}
                  onChange={(v) => updateLocation(l.id, { auto_publish_enabled: v })}
                  label="Publish 5-star replies automatically"
                  description="Only high-confidence drafts that pass every safety check. Everything else still waits for approval."
                />
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-5">
                <span className="flex items-center gap-1.5 text-[13px] text-ink/40">
                  <Icon name="refresh" className="size-3.5" />
                  {simulation ? "Loaded from the review dataset" : l.last_synced_at ? <>Last synced <RelativeTime at={l.last_synced_at} /></> : "Not synced yet"}
                </span>
                <div className="flex gap-2">
                  {canPublish && (
                    <Button size="sm" variant="ghost" icon="pencil" onClick={() => openForm(l)}>
                      Edit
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
        open={adding || editing !== null}
        onClose={closeForm}
        title={editing ? `Edit ${editing.name}` : "Add a location"}
        description={editing ? "Name and address as your customers know them." : "You can connect it to its Google Business Profile afterwards."}
        footer={
          <>
            <Button onClick={closeForm}>Cancel</Button>
            <Button variant="brand" icon={editing ? "check" : "plus"} disabled={!form.name.trim() || busy === "form"} onClick={submit}>
              {editing ? "Save" : "Add location"}
            </Button>
          </>
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (form.name.trim()) submit();
          }}
        >
          {(
            [
              ["name", "Name", "e.g. Harbor View Bar & Grill"],
              ["city", "City", "e.g. Honolulu"],
              ["address", "Street address", "e.g. 1 Ala Moana Blvd"],
            ] as const
          ).map(([key, label, placeholder]) => (
            <label key={key} className="block space-y-1.5">
              <span className="text-[15px] font-medium text-ink/90">{label}</span>
              <input
                value={form[key]}
                required={key === "name"}
                maxLength={key === "address" ? 300 : 200}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                placeholder={placeholder}
                className={INPUT}
              />
            </label>
          ))}
          {!editing && (
            <div className="space-y-1.5">
              <span className="text-[15px] font-medium text-ink/90">Reply voice</span>
              <Select
                label="Reply voice"
                value={form.persona_key}
                onChange={(v) => setForm((f) => ({ ...f, persona_key: v }))}
                options={Object.entries(PERSONA_LABEL).map(([value, label]) => ({ value, label }))}
                className="w-full"
              />
            </div>
          )}
          <button type="submit" hidden />
        </form>
        {!editing && !simulation && (
          <p className="mt-4 flex items-start gap-2 text-[13px] text-ink/45">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            Reviews start coming in once Google Business Profile is connected for your organization.
          </p>
        )}
      </Modal>
    </div>
  );
}
