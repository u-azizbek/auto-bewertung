"use client";

import { useState } from "react";

import { Icon } from "@/components/dashboard/icons";
import { useApi, useDashboard } from "@/components/dashboard/store";
import { Avatar, Badge, Button, ButtonLink, cx, INPUT, Modal, PageHeader, Panel, PanelHeader, Spinner, Toggle, type BadgeTone } from "@/components/dashboard/ui";
import type { Role } from "@/lib/api";
import { send, type Member } from "@/lib/dashboard-api";
import { formatDate } from "@/lib/format";

const ROLE: Record<Role, { tone: BadgeTone; hint: string }> = {
  owner: { tone: "action", hint: "Everything, including billing and team" },
  manager: { tone: "info", hint: "Approve and publish replies, change settings" },
  agent: { tone: "good", hint: "Edit drafts; a manager publishes" },
  viewer: { tone: "neutral", hint: "Read-only access to reviews and reports" },
};

export function AccountView() {
  const { me, logOut, locations, org, orgId, updateMe, act } = useDashboard();
  const role = (org?.role ?? me?.organizations.find((o) => o.id === orgId)?.role ?? "viewer") as Role;
  const [name, setName] = useState<string | null>(null);
  const [orgName, setOrgName] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [saving, setSaving] = useState<"profile" | "org" | "notify" | null>(null);
  const { data: team } = useApi<Member[]>(orgId ? `/organizations/${orgId}/members` : null);
  const displayName = name ?? me?.full_name ?? "";
  const notify = me?.notifications;
  const setNotify = async (patch: Partial<NonNullable<typeof notify>>) => {
    if (!notify) return;
    setSaving("notify");
    await updateMe({ notifications: { ...notify, ...patch } });
    setSaving(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Account settings" description="Your profile, your organization and the people who can use it." />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Profile" icon="user" />
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <span className="scale-125 p-1">
                <Avatar name={displayName || me?.email || "?"} />
              </span>
              <div>
                <p className="text-lg font-medium">{displayName || "–"}</p>
                <p className="text-sm text-ink/50">{me?.email ?? "Loading…"}</p>
              </div>
              <span className="ml-auto">
                <Badge tone={ROLE[role].tone}>{role[0].toUpperCase() + role.slice(1)}</Badge>
              </span>
            </div>
            <form
              className="mt-6 grid gap-4 sm:grid-cols-2"
              onSubmit={async (e) => {
                e.preventDefault();
                setSaving("profile");
                if (await updateMe({ full_name: displayName.trim() })) setName(null);
                setSaving(null);
              }}
            >
              <label className="space-y-2">
                <span className="block text-[15px] font-medium text-ink/90">Full name</span>
                <input value={displayName} maxLength={200} onChange={(e) => setName(e.target.value)} className={INPUT} />
              </label>
              <label className="space-y-2">
                <span className="block text-[15px] font-medium text-ink/90">Email</span>
                <input value={me?.email ?? ""} readOnly className={cx(INPUT, "text-ink/50")} />
              </label>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" variant="brand" size="sm" disabled={name === null || name.trim() === (me?.full_name ?? "") || saving === "profile"}>
                  {saving === "profile" && <Spinner />}
                  Save profile
                </Button>
              </div>
            </form>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader
              title="Team"
              description={team ? `${team.length} ${team.length === 1 ? "person" : "people"} in ${org?.name ?? "your organization"}` : "Loading…"}
              icon="users"
              action={
                (role === "owner" || role === "manager") && (
                  <Button size="sm" variant="brand" icon="plus" onClick={() => setInviting(true)}>
                    Invite
                  </Button>
                )
              }
            />
            <div className="dash-scroll mt-5 overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="text-left text-[13px] text-ink/45">
                  <tr>
                    <th scope="col" className="pb-3 font-medium">Person</th>
                    <th scope="col" className="pb-3 font-medium">Role</th>
                    <th scope="col" className="pb-3 text-right font-medium">Member since</th>
                  </tr>
                </thead>
                <tbody>
                  {(team ?? []).map((m) => (
                    <tr key={m.user_id} className="border-t border-ink/5">
                      <td className="py-3">
                        <span className="flex items-center gap-3">
                          <Avatar name={m.full_name || m.email} size="sm" />
                          <span className="min-w-0">
                            <span className="block font-medium">
                              {m.full_name || m.email.split("@")[0]}
                              {m.user_id === me?.id && <span className="ml-1.5 text-[12px] font-normal text-ink/40">you</span>}
                            </span>
                            <span className="block truncate text-[12px] text-ink/45">{m.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className="py-3">
                        <Badge tone={ROLE[m.role].tone}>{m.role[0].toUpperCase() + m.role.slice(1)}</Badge>
                      </td>
                      <td className="py-3 text-right text-ink/45">{formatDate(m.joined_at, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {(Object.keys(ROLE) as Role[]).map((r) => (
                <li key={r} className="flex items-start gap-2 text-[13px] text-ink/50">
                  <Badge tone={ROLE[r].tone}>{r[0].toUpperCase() + r.slice(1)}</Badge>
                  <span className="pt-0.5">{ROLE[r].hint}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Email notifications" description="Saved to your account. Emails start once an email provider is connected." icon="mail" />
            {notify && (
              <div className="mt-6 space-y-5">
                <Toggle checked={notify.instant_negative} disabled={saving === "notify"} onChange={(v) => setNotify({ instant_negative: v })} label="New 1–2 star reviews" description="Right away, so someone can respond the same day" />
                <Toggle checked={notify.weekly_summary} disabled={saving === "notify"} onChange={(v) => setNotify({ weekly_summary: v })} label="Weekly digest" description="Every Monday at 08:00: new reviews, replies and open items" />
                <Toggle checked={notify.monthly_report} disabled={saving === "notify"} onChange={(v) => setNotify({ monthly_report: v })} label="Monthly report" description="On the 1st: the full summary for the month before" />
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-4 xl:sticky xl:top-[92px]">
          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Organization" icon="store" />
            {role === "owner" && org ? (
              <form
                className="mt-5 flex gap-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const next = (orgName ?? org.name).trim();
                  if (!next || next === org.name) return;
                  setSaving("org");
                  if (await act(() => send("PATCH", `/organizations/${org.id}`, { name: next }), "Organization renamed")) setOrgName(null);
                  setSaving(null);
                }}
              >
                <input aria-label="Organization name" value={orgName ?? org.name} maxLength={200} onChange={(e) => setOrgName(e.target.value)} className={cx(INPUT, "h-10 text-sm")} />
                <Button type="submit" size="sm" className="h-10" disabled={orgName === null || !orgName.trim() || orgName.trim() === org.name || saving === "org"}>
                  Save
                </Button>
              </form>
            ) : (
              <p className="mt-5 font-medium">{org?.name ?? "…"}</p>
            )}
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink/50">Plan</dt>
                <dd>{org?.is_simulation ? <Badge tone="info">Simulation</Badge> : <Badge tone="info">Pilot</Badge>}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink/50">Locations</dt>
                <dd>{locations.length}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink/50">Google Business Profile</dt>
                <dd>
                  {org?.is_simulation ? (
                    <Badge tone="neutral">Not used</Badge>
                  ) : org?.google_connected ? (
                    <Badge tone="good" icon="check">Connected</Badge>
                  ) : (
                    <Badge tone="warning">Not connected</Badge>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink/50">AI drafting</dt>
                <dd>{org?.ai_connected ? <Badge tone="good" icon="sparkle">AI model</Badge> : <Badge tone="neutral">Templates</Badge>}</dd>
              </div>
            </dl>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Security" icon="key" />
            <div className="mt-5 space-y-3">
              <p className="text-sm leading-relaxed text-ink/55">
                To change your password, ask the owner of your organization to reset it. Self-service reset is coming soon.
              </p>
              <Button icon="logout" className="w-full" onClick={logOut}>
                Log out
              </Button>
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Developer" description="For testing the real backend" icon="bolt" />
            <p className="mt-4 text-sm leading-relaxed text-ink/55">
              Send a test review through the real AI pipeline (moderation, PII masking, drafting, guardrails) and approve it.
            </p>
            <ButtonLink href="/dashboard/pipeline" size="sm" className="mt-4 w-full">
              Open live pipeline
              <Icon name="arrow" className="size-4" />
            </ButtonLink>
          </Panel>
        </div>
      </div>

      <Modal
        open={inviting}
        onClose={() => setInviting(false)}
        title="Invite a team member"
        description="Give a colleague access to your reviews and replies."
      >
        <div className="space-y-4 text-[15px] leading-relaxed text-ink/70">
          <p>
            Email invitations are coming soon. Until then, ask your teammate to sign up with their own email address, then contact us and we&apos;ll add them
            to {org?.name ?? "your organization"} with the role you choose.
          </p>
          <ul className="space-y-2">
            {(Object.keys(ROLE) as Role[])
              .filter((r) => r !== "owner")
              .map((r) => (
                <li key={r} className="flex items-start gap-2 text-sm">
                  <Badge tone={ROLE[r].tone}>{r[0].toUpperCase() + r.slice(1)}</Badge>
                  <span className="pt-0.5 text-ink/55">{ROLE[r].hint}</span>
                </li>
              ))}
          </ul>
          <div className="flex justify-end pt-2">
            <Button onClick={() => setInviting(false)}>Close</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
