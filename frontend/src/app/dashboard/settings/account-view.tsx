"use client";

import { useState } from "react";

import { Icon } from "@/components/dashboard/icons";
import { useDashboard } from "@/components/dashboard/store";
import { Avatar, Badge, Button, ButtonLink, cx, INPUT, Meter, Modal, PageHeader, Panel, PanelHeader, Select, Toggle, type BadgeTone } from "@/components/dashboard/ui";
import { ORGANIZATION, TEAM } from "@/lib/demo/data";
import type { Role } from "@/lib/api";

const ROLE: Record<Role, { tone: BadgeTone; hint: string }> = {
  owner: { tone: "signal", hint: "Everything, including billing and team" },
  manager: { tone: "info", hint: "Approve and publish replies, change settings" },
  agent: { tone: "good", hint: "Edit drafts; a manager publishes" },
  viewer: { tone: "neutral", hint: "Read-only access to reviews and reports" },
};

export function AccountView() {
  const { me, toast, logOut, locations } = useDashboard();
  const org = me?.organizations[0];
  const role = (org?.role ?? "owner") as Role;
  const [name, setName] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [inviteRole, setInviteRole] = useState<Role>("agent");
  const [notify, setNotify] = useState({ negative: true, digest: true, product: false });
  const displayName = name ?? me?.full_name ?? "";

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
                <p className="text-sm text-white/50">{me?.email ?? "Loading…"}</p>
              </div>
              <span className="ml-auto">
                <Badge tone={ROLE[role].tone}>{role[0].toUpperCase() + role.slice(1)}</Badge>
              </span>
            </div>
            <form
              className="mt-6 grid gap-4 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                toast("Profile saved");
              }}
            >
              <label className="space-y-2">
                <span className="block text-[15px] font-medium text-white/90">Full name</span>
                <input value={displayName} onChange={(e) => setName(e.target.value)} className={INPUT} />
              </label>
              <label className="space-y-2">
                <span className="block text-[15px] font-medium text-white/90">Email</span>
                <input value={me?.email ?? ""} readOnly className={cx(INPUT, "text-white/50")} />
              </label>
              <div className="flex justify-end sm:col-span-2">
                <Button type="submit" variant="sky" size="sm" disabled={name === null}>
                  Save profile
                </Button>
              </div>
            </form>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader
              title="Team"
              description={`${TEAM.length} people in ${org?.name ?? ORGANIZATION}`}
              icon="users"
              action={
                <Button size="sm" variant="sky" icon="plus" onClick={() => setInviting(true)}>
                  Invite
                </Button>
              }
            />
            <div className="dash-scroll mt-5 overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="text-left text-[13px] text-white/45">
                  <tr>
                    <th scope="col" className="pb-3 font-medium">Person</th>
                    <th scope="col" className="pb-3 font-medium">Role</th>
                    <th scope="col" className="pb-3 font-medium">Locations</th>
                    <th scope="col" className="pb-3 text-right font-medium">Last active</th>
                  </tr>
                </thead>
                <tbody>
                  {TEAM.map((m) => (
                    <tr key={m.email} className="border-t border-white/5">
                      <td className="py-3">
                        <span className="flex items-center gap-3">
                          <Avatar name={m.name} size="sm" />
                          <span className="min-w-0">
                            <span className="block font-medium">{m.name}</span>
                            <span className="block truncate text-[12px] text-white/45">{m.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className="py-3">
                        <Badge tone={ROLE[m.role].tone}>{m.role[0].toUpperCase() + m.role.slice(1)}</Badge>
                      </td>
                      <td className="py-3 text-white/65">{m.locations}</td>
                      <td className="py-3 text-right text-white/45">{m.lastActive}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-5 grid gap-2 sm:grid-cols-2">
              {(Object.keys(ROLE) as Role[]).map((r) => (
                <li key={r} className="flex items-start gap-2 text-[13px] text-white/50">
                  <Badge tone={ROLE[r].tone}>{r[0].toUpperCase() + r.slice(1)}</Badge>
                  <span className="pt-0.5">{ROLE[r].hint}</span>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Email notifications" icon="mail" />
            <div className="mt-6 space-y-5">
              <Toggle checked={notify.negative} onChange={(v) => setNotify((n) => ({ ...n, negative: v }))} label="New 1–2 star reviews" description="Right away, for locations you look after" />
              <Toggle checked={notify.digest} onChange={(v) => setNotify((n) => ({ ...n, digest: v }))} label="Daily digest" description="At 08:00: drafts waiting for you and replies published yesterday" />
              <Toggle checked={notify.product} onChange={(v) => setNotify((n) => ({ ...n, product: v }))} label="Product updates" description="New features, about once a month" />
            </div>
          </Panel>
        </div>

        <div className="space-y-4 xl:sticky xl:top-[92px]">
          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Organization" icon="store" />
            <dl className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-white/50">Name</dt>
                <dd className="font-medium">{org?.name ?? ORGANIZATION}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-white/50">Plan</dt>
                <dd>
                  <Badge tone="info">Pilot</Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-white/50">Locations</dt>
                <dd>{locations.length} of 10</dd>
              </div>
            </dl>
            <div className="mt-5">
              <div className="mb-2 flex justify-between text-sm">
                <span className="text-white/50">AI drafts this month</span>
                <span className="tabular-nums">312 / 2,000</span>
              </div>
              <Meter value={15.6} label="AI drafts used this month" />
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Security" icon="key" />
            <div className="mt-5 space-y-3">
              <p className="text-sm leading-relaxed text-white/55">
                To change your password, ask the owner of your organization to reset it. Self-service reset is coming soon.
              </p>
              <Button icon="logout" className="w-full" onClick={logOut}>
                Log out
              </Button>
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Developer" description="For testing the real backend" icon="bolt" />
            <p className="mt-4 text-sm leading-relaxed text-white/55">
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
        description="They get an email with a link to set their password."
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const email = String(new FormData(e.currentTarget).get("email"));
            setInviting(false);
            toast(`Invitation sent to ${email}`);
          }}
        >
          <label className="block space-y-2">
            <span className="block text-[15px] font-medium text-white/90">Email</span>
            <input name="email" type="email" required placeholder="name@company.com" className={INPUT} />
          </label>
          <div className="space-y-2">
            <span className="block text-[15px] font-medium text-white/90">Role</span>
            <Select
              label="Role"
              value={inviteRole}
              onChange={(v) => setInviteRole(v as Role)}
              options={(Object.keys(ROLE) as Role[]).filter((r) => r !== "owner").map((r) => ({ value: r, label: `${r[0].toUpperCase() + r.slice(1)}: ${ROLE[r].hint}` }))}
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={() => setInviting(false)}>Cancel</Button>
            <Button type="submit" variant="primary" icon="mail">
              Send invitation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
