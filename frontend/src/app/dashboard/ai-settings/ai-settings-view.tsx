"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Icon, Stars } from "@/components/dashboard/icons";
import { useDashboard } from "@/components/dashboard/store";
import { Avatar, Badge, Button, cx, INPUT, LoadingBlocks, PageHeader, Panel, PanelHeader, Segmented, Select, Spinner, Toggle } from "@/components/dashboard/ui";
import { send, type AiSettings, type PreviewReply, type Tone } from "@/lib/dashboard-api";
import { languageName, wordCount } from "@/lib/format";

type ReplyLength = AiSettings["length"];

const DEFAULT_SETTINGS: AiSettings = {
  auto_positive: false,
  auto_negative: false,
  tone: "friendly",
  length: "standard",
  reply_language: "match",
  mention_topics: true,
  sign_off: "",
  business_context: "",
  avoid_words: ["refund", "discount"],
  apologize: true,
  offer_contact: true,
  contact_channel: "",
  manual_below_stars: 1,
};

const TONES: { value: Tone; label: string; hint: string }[] = [
  { value: "friendly", label: "Friendly", hint: "Warm and personal, uses “du” in German" },
  { value: "professional", label: "Professional", hint: "Polite and clear, uses “Sie”" },
  { value: "warm", label: "Warm", hint: "Heartfelt and welcoming, like a host" },
  { value: "formal", label: "Formal", hint: "Reserved, for premium or B2B brands" },
];
const LENGTHS: { value: ReplyLength; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "standard", label: "Standard" },
  { value: "detailed", label: "Detailed" },
];


const SAFETY = [
  "Names, emails, phone numbers and order numbers are masked before the AI sees a review",
  "Drafts that promise refunds, vouchers or discounts are held back",
  "Contact details you didn't provide are never added",
  "Reviews with legal language, threats or instructions to the AI go to a person",
];

function Section({ title, description, icon, children }: { title: string; description: string; icon: "bolt" | "voice" | "store" | "thumbDown" | "shield"; children: ReactNode }) {
  return (
    <Panel className="p-5 sm:p-6">
      <PanelHeader title={title} description={description} icon={icon === "voice" ? "message" : icon} />
      <div className="mt-6 space-y-5">{children}</div>
    </Panel>
  );
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="block text-[15px] font-medium text-ink/90">
        {label}
      </label>
      {children}
      {hint && <p className="text-[13px] text-ink/45">{hint}</p>}
    </div>
  );
}

export function AiSettingsView() {
  const { org } = useDashboard();
  if (!org) {
    return (
      <div className="space-y-6">
        <PageHeader title="AI assistant" description="Decide how the AI writes replies and when they may be published without a person." />
        <LoadingBlocks tiles={0} rows={2} />
      </div>
    );
  }
  // Remount when the saved settings change, so the form starts from what's stored.
  return <SettingsForm key={`${org.id}:${JSON.stringify(org.ai_settings)}`} saved={org.ai_settings} orgId={org.id} />;
}

function SettingsForm({ saved, orgId }: { saved: AiSettings; orgId: string }) {
  const { saveSettings, toast, canPublish, org } = useDashboard();
  const [s, setS] = useState<AiSettings>(saved);
  const [sample, setSample] = useState(0);
  const [variant, setVariant] = useState(0);
  const [avoidDraft, setAvoidDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [previews, setPreviews] = useState<PreviewReply[] | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const set = <K extends keyof AiSettings>(k: K, v: AiSettings[K]) => setS((p) => ({ ...p, [k]: v }));

  // Example replies to the organization's own reviews, written with the settings on screen.
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      setPreviewLoading(true);
      send<PreviewReply[]>("POST", `/organizations/${orgId}/ai-settings/preview`, { settings: s, variant }).then(
        (list) => {
          if (cancelled) return;
          setPreviews(list);
          setPreviewLoading(false);
        },
        () => !cancelled && setPreviewLoading(false),
      );
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [s, variant, orgId]);

  const review = previews?.[sample];
  const route = !review
    ? null
    : s.manual_below_stars && review.rating <= s.manual_below_stars
      ? { label: "Goes to a person, no AI draft", tone: "warning" as const, icon: "user" as const }
      : (review.rating >= 4 && s.auto_positive) || (review.rating <= 3 && s.auto_negative && s.auto_positive)
        ? { label: "Published automatically", tone: "good" as const, icon: "bolt" as const }
        : { label: "Draft waits for approval", tone: "info" as const, icon: "approve" as const };

  const save = async () => {
    if (s.offer_contact && !s.contact_channel.trim()) {
      toast("Add a contact address, or turn off the contact invitation", "error");
      return;
    }
    setSaving(true);
    if (!(await saveSettings(s))) setSaving(false);
  };

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="AI assistant"
        description="Decide how the AI writes replies and when they may be published without a person."
        actions={
          canPublish && (
            <Button size="sm" icon="refresh" onClick={() => setS(DEFAULT_SETTINGS)}>
              Reset to defaults
            </Button>
          )
        }
      />

      {!canPublish && (
        <Panel className="flex items-center gap-3 p-4 text-sm text-ink/60">
          <Icon name="lock" className="size-4 shrink-0" />
          Only owners and managers can change these settings. You can try them out in the preview.
        </Panel>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="space-y-4">
          <Section title="Automatic replies" description="By default every draft waits for approval" icon="bolt">
            <Toggle
              checked={s.auto_positive}
              onChange={(v) => setS((p) => ({ ...p, auto_positive: v, auto_negative: v && p.auto_negative }))}
              label="Publish replies to 4–5 star reviews automatically"
              description="Only high-confidence drafts that pass every safety check. Turn on per location under Locations."
            />
            <Toggle
              checked={s.auto_negative}
              disabled={!s.auto_positive}
              onChange={(v) => set("auto_negative", v)}
              label="Also publish replies to 1–3 star reviews"
              description={
                <span className="inline-flex flex-wrap items-center gap-2">
                  Unhappy customers usually deserve a personal reply.
                  <Badge tone="warning">Not recommended</Badge>
                </span>
              }
            />
          </Section>

          <Section title="Tone and style" description="How replies sound" icon="voice">
            <Field label="Tone">
              <div className="grid gap-2 sm:grid-cols-2">
                {TONES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    aria-pressed={s.tone === t.value}
                    onClick={() => set("tone", t.value)}
                    className={cx(
                      "well rounded-2xl p-3.5 text-left transition",
                      s.tone === t.value ? "border-brand/50 bg-brand/[0.08] ring-4 ring-brand/10" : "hover:border-ink/15",
                    )}
                  >
                    <span className="flex items-center justify-between font-medium">
                      {t.label}
                      {s.tone === t.value && <Icon name="check" className="size-4 text-brand" />}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ink/50">{t.hint}</span>
                  </button>
                ))}
              </div>
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Length" hint="Short ≈ 15 words, standard ≈ 35, detailed ≈ 60">
                <Segmented label="Reply length" value={s.length} onChange={(v) => set("length", v)} options={LENGTHS} />
              </Field>
              <Field label="Reply language">
                <Select
                  label="Reply language"
                  value={s.reply_language}
                  onChange={(v) => set("reply_language", v as AiSettings["reply_language"])}
                  options={[
                    { value: "match", label: "Same as the review" },
                    { value: "de", label: "Always German" },
                    { value: "en", label: "Always English" },
                  ]}
                  className="w-full"
                />
              </Field>
            </div>
            <Toggle checked={s.mention_topics} onChange={(v) => set("mention_topics", v)} label="Refer to what the customer mentioned" description="For example the food, the room or the wait, so replies don't feel generic." />
          </Section>

          <Section title="Your business" description="Facts the AI may use, and words it must not" icon="store">
            <Field label="Business context" htmlFor="ctx" hint="The AI only states facts written here. It never invents opening hours, prices or offers.">
              <textarea id="ctx" rows={3} value={s.business_context} onChange={(e) => set("business_context", e.target.value)} className={cx(INPUT, "h-auto resize-y py-3 leading-relaxed")} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Sign-off" htmlFor="signoff" hint="Added under every reply">
                <input id="signoff" value={s.sign_off} onChange={(e) => set("sign_off", e.target.value)} className={INPUT} />
              </Field>
              <Field label="Words to avoid" htmlFor="avoid" hint="Press Enter to add">
                <div className="well flex min-h-11 flex-wrap items-center gap-1.5 rounded-2xl px-2 py-1.5 focus-within:border-brand/50">
                  {s.avoid_words.map((w) => (
                    <span key={w} className="flex items-center gap-1 rounded-full bg-ink/8 py-0.5 pr-1 pl-2.5 text-sm">
                      {w}
                      <button type="button" aria-label={`Remove ${w}`} onClick={() => set("avoid_words", s.avoid_words.filter((x) => x !== w))} className="grid size-5 place-items-center rounded-full text-ink/45 hover:bg-ink/10 hover:text-ink">
                        <Icon name="x" className="size-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    id="avoid"
                    value={avoidDraft}
                    onChange={(e) => setAvoidDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        const w = avoidDraft.trim();
                        if (w && !s.avoid_words.includes(w)) set("avoid_words", [...s.avoid_words, w]);
                        setAvoidDraft("");
                      } else if (e.key === "Backspace" && !avoidDraft && s.avoid_words.length) {
                        set("avoid_words", s.avoid_words.slice(0, -1));
                      }
                    }}
                    placeholder={s.avoid_words.length ? "" : "e.g. refund"}
                    className="min-w-24 flex-1 bg-transparent px-1.5 text-[15px] outline-none placeholder:text-ink/30"
                  />
                </div>
              </Field>
            </div>
          </Section>

          <Section title="Negative reviews" description="Replies to 1–3 star reviews" icon="thumbDown">
            <Toggle checked={s.apologize} onChange={(v) => set("apologize", v)} label="Apologise for the experience" description="Says sorry without admitting fault or promising compensation." />
            <Toggle checked={s.offer_contact} onChange={(v) => set("offer_contact", v)} label="Invite the customer to get in touch" description="Moves the conversation out of the public reply." />
            {s.offer_contact && (
              <Field label="Contact address" htmlFor="contact" hint="The only contact detail the AI may include">
                <input id="contact" value={s.contact_channel} onChange={(e) => set("contact_channel", e.target.value)} className={INPUT} />
              </Field>
            )}
            <Field label="Always send to a person" hint="These reviews skip the AI entirely">
              <Select
                label="Always send to a person"
                value={String(s.manual_below_stars)}
                onChange={(v) => set("manual_below_stars", Number(v))}
                options={[
                  { value: "0", label: "Never, draft every review" },
                  { value: "1", label: "1-star reviews" },
                  { value: "2", label: "1- and 2-star reviews" },
                ]}
                className="w-full sm:w-72"
              />
            </Field>
          </Section>

          <Panel className="p-5 sm:p-6">
            <PanelHeader title="Safety checks" description="Always on, for every location" icon="shield" />
            <ul className="mt-5 space-y-3">
              {SAFETY.map((t) => (
                <li key={t} className="flex items-start gap-3 text-[15px] text-ink/75">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-success/12 text-success">
                    <Icon name="lock" className="size-3.5" />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </Panel>
        </div>

        <div className="space-y-4 xl:sticky xl:top-[92px]">
          <Panel className="overflow-hidden">
            <div className="border-b border-ink/6 p-5">
              <PanelHeader
                title="Live preview"
                description="Updates as you change settings"
                icon="eye"
                action={
                  <Button variant="ghost" size="sm" icon="refresh" onClick={() => setVariant((v) => v + 1)}>
                    Rephrase
                  </Button>
                }
              />
              {previews && (
                <div className="mt-4">
                  <Segmented
                    size="sm"
                    label="Example review"
                    value={String(sample)}
                    onChange={(v) => setSample(Number(v))}
                    options={previews.map((p, i) => ({ value: String(i), label: `${p.rating} ★ ${languageName(p.language)}` }))}
                  />
                </div>
              )}
            </div>
            {!review ? (
              <div className="grid h-60 place-items-center">
                <Spinner className="size-5 text-ink/40" />
              </div>
            ) : (
              <div className="p-5">
                <div className="flex gap-3">
                  <Avatar name={review.author} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{review.author}</span>
                      <Stars value={review.rating} className="size-3" />
                    </div>
                    <p className="mt-1 line-clamp-5 text-sm leading-relaxed text-ink/70">{review.text}</p>
                  </div>
                </div>
                {route?.icon === "user" ? (
                  <div className="mt-4 rounded-2xl border border-warning/20 bg-warning/[0.07] p-4 text-sm text-ink/70">
                    With these settings the AI doesn&apos;t draft a reply to this review. It goes straight to a person on your team.
                  </div>
                ) : (
                  <div className={cx("mt-4 rounded-2xl border border-brand/25 bg-brand/[0.07] p-4 transition-opacity", previewLoading && "opacity-60")}>
                    <p className="flex items-center justify-between text-[13px]">
                      <span className="flex items-center gap-1.5 font-medium text-brand">
                        <Icon name="sparkle" className="size-3.5" />
                        Example reply
                      </span>
                      <span className="text-ink/45">{wordCount(review.reply)} words</span>
                    </p>
                    <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line">{review.reply}</p>
                  </div>
                )}
                {route && (
                  <div className="mt-4 flex items-center justify-between gap-2 text-sm">
                    <span className="text-ink/45">What happens</span>
                    <Badge tone={route.tone} icon={route.icon}>
                      {route.label}
                    </Badge>
                  </div>
                )}
              </div>
            )}
          </Panel>
          <p className="flex items-start gap-2 px-1 text-[13px] leading-relaxed text-ink/40">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            {org?.ai_connected
              ? "The preview uses a quick template so it can update as you type. Real AI drafts follow the same settings but are worded freely."
              : "Examples are your own recent reviews. Replies come from a template until the AI model is connected; real drafts will vary more."}
          </p>
        </div>
      </div>

      {dirty && canPublish && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:left-[272px]">
          <div className="popover animate-toast-in flex w-full max-w-xl items-center gap-3 rounded-full py-2 pr-2 pl-5">
            <span className="size-2 rounded-full bg-action" />
            <span className="flex-1 text-sm">You have unsaved changes</span>
            <Button variant="ghost" size="sm" onClick={() => setS(saved)}>
              Discard
            </Button>
            <Button variant="primary" size="sm" disabled={saving} onClick={save}>
              {saving ? <Spinner /> : <Icon name="check" className="size-4" />}
              Save changes
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
