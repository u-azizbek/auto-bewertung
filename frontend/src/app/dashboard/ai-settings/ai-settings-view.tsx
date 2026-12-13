"use client";

import { useState, type ReactNode } from "react";

import { Icon, Stars } from "@/components/dashboard/icons";
import { useDashboard } from "@/components/dashboard/store";
import { Avatar, Badge, Button, cx, INPUT, PageHeader, Panel, PanelHeader, Segmented, Select, Toggle } from "@/components/dashboard/ui";
import {
  composeReply,
  DEFAULT_SETTINGS,
  wordCount,
  type AiSettings,
  type Language,
  type ReplyLength,
  type Tone,
  type Topic,
} from "@/lib/demo/reply-composer";

const TONES: { value: Tone; label: string; hint: string }[] = [
  { value: "friendly", label: "Friendly", hint: "Warm and personal, uses “du” in German" },
  { value: "professional", label: "Professional", hint: "Polite and clear, uses “Sie”" },
  { value: "warm", label: "Casual", hint: "Relaxed, like a regular at the counter" },
  { value: "formal", label: "Formal", hint: "Reserved, for premium or B2B brands" },
];
const LENGTHS: { value: ReplyLength; label: string }[] = [
  { value: "short", label: "Short" },
  { value: "standard", label: "Standard" },
  { value: "detailed", label: "Detailed" },
];

const SAMPLES: { id: string; label: string; review: { author: string; rating: number; language: Language; topics: Topic[]; text: string } }[] = [
  { id: "pos", label: "5 ★ German", review: { author: "Lena Schubert", rating: 5, language: "de", topics: ["Bread & pastries", "Staff"], text: "Tolles Brot und ein wirklich freundliches Team. Komme gern wieder!" } },
  { id: "mid", label: "3 ★ English", review: { author: "Grace Miller", rating: 3, language: "en", topics: ["Wait time", "Coffee"], text: "Good coffee, but I waited almost 15 minutes on a Sunday morning." } },
  { id: "neg", label: "1 ★ German", review: { author: "Felix Wagner", rating: 1, language: "de", topics: ["Staff"], text: "Unfreundliche Bedienung, wurde einfach ignoriert. Nie wieder." } },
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
      <label htmlFor={htmlFor} className="block text-[15px] font-medium text-white/90">
        {label}
      </label>
      {children}
      {hint && <p className="text-[13px] text-white/45">{hint}</p>}
    </div>
  );
}

export function AiSettingsView() {
  const { settings: saved, saveSettings, toast } = useDashboard();
  const [s, setS] = useState<AiSettings>(saved);
  const [sample, setSample] = useState("pos");
  const [variant, setVariant] = useState(0);
  const [avoidDraft, setAvoidDraft] = useState("");
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const set = <K extends keyof AiSettings>(k: K, v: AiSettings[K]) => setS((p) => ({ ...p, [k]: v }));

  const review = SAMPLES.find((x) => x.id === sample)!.review;
  const reply = composeReply(review, s, variant);
  const route =
    s.manualBelowStars && review.rating <= s.manualBelowStars
      ? { label: "Goes to a person, no AI draft", tone: "warning" as const, icon: "user" as const }
      : (review.rating >= 4 && s.autoPositive) || (review.rating <= 3 && s.autoNegative && s.autoPositive)
        ? { label: "Published automatically", tone: "good" as const, icon: "bolt" as const }
        : { label: "Draft waits for approval", tone: "info" as const, icon: "approve" as const };

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title="AI assistant"
        description="Decide how the AI writes replies and when they may be published without a person."
        actions={
          <Button size="sm" icon="refresh" onClick={() => setS(DEFAULT_SETTINGS)}>
            Reset to defaults
          </Button>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="space-y-4">
          <Section title="Automatic replies" description="By default every draft waits for approval" icon="bolt">
            <Toggle
              checked={s.autoPositive}
              onChange={(v) => setS((p) => ({ ...p, autoPositive: v, autoNegative: v && p.autoNegative }))}
              label="Publish replies to 4–5 star reviews automatically"
              description="Only high-confidence drafts that pass every safety check. Turn on per location under Locations."
            />
            <Toggle
              checked={s.autoNegative}
              disabled={!s.autoPositive}
              onChange={(v) => set("autoNegative", v)}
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
                      s.tone === t.value ? "border-sky/50 bg-sky/[0.08] ring-4 ring-sky/10" : "hover:border-white/15",
                    )}
                  >
                    <span className="flex items-center justify-between font-medium">
                      {t.label}
                      {s.tone === t.value && <Icon name="check" className="size-4 text-sky" />}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-white/50">{t.hint}</span>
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
                  value={s.replyLanguage}
                  onChange={(v) => set("replyLanguage", v as AiSettings["replyLanguage"])}
                  options={[
                    { value: "match", label: "Same as the review" },
                    { value: "de", label: "Always German" },
                    { value: "en", label: "Always English" },
                  ]}
                  className="w-full"
                />
              </Field>
            </div>
            <Toggle checked={s.mentionTopics} onChange={(v) => set("mentionTopics", v)} label="Refer to what the customer mentioned" description="For example the bread, the coffee or the wait, so replies don't feel generic." />
          </Section>

          <Section title="Your business" description="Facts the AI may use, and words it must not" icon="store">
            <Field label="Business context" htmlFor="ctx" hint="The AI only states facts written here. It never invents opening hours, prices or offers.">
              <textarea id="ctx" rows={3} value={s.businessContext} onChange={(e) => set("businessContext", e.target.value)} className={cx(INPUT, "h-auto resize-y py-3 leading-relaxed")} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Sign-off" htmlFor="signoff" hint="Added under every reply">
                <input id="signoff" value={s.signOff} onChange={(e) => set("signOff", e.target.value)} className={INPUT} />
              </Field>
              <Field label="Words to avoid" htmlFor="avoid" hint="Press Enter to add">
                <div className="well flex min-h-11 flex-wrap items-center gap-1.5 rounded-2xl px-2 py-1.5 focus-within:border-sky/50">
                  {s.avoidWords.map((w) => (
                    <span key={w} className="flex items-center gap-1 rounded-full bg-white/8 py-0.5 pr-1 pl-2.5 text-sm">
                      {w}
                      <button type="button" aria-label={`Remove ${w}`} onClick={() => set("avoidWords", s.avoidWords.filter((x) => x !== w))} className="grid size-5 place-items-center rounded-full text-white/45 hover:bg-white/10 hover:text-white">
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
                        if (w && !s.avoidWords.includes(w)) set("avoidWords", [...s.avoidWords, w]);
                        setAvoidDraft("");
                      } else if (e.key === "Backspace" && !avoidDraft && s.avoidWords.length) {
                        set("avoidWords", s.avoidWords.slice(0, -1));
                      }
                    }}
                    placeholder={s.avoidWords.length ? "" : "e.g. refund"}
                    className="min-w-24 flex-1 bg-transparent px-1.5 text-[15px] outline-none placeholder:text-white/30"
                  />
                </div>
              </Field>
            </div>
          </Section>

          <Section title="Negative reviews" description="Replies to 1–3 star reviews" icon="thumbDown">
            <Toggle checked={s.apologize} onChange={(v) => set("apologize", v)} label="Apologise for the experience" description="Says sorry without admitting fault or promising compensation." />
            <Toggle checked={s.offerContact} onChange={(v) => set("offerContact", v)} label="Invite the customer to get in touch" description="Moves the conversation out of the public reply." />
            {s.offerContact && (
              <Field label="Contact address" htmlFor="contact" hint="The only contact detail the AI may include">
                <input id="contact" value={s.contactChannel} onChange={(e) => set("contactChannel", e.target.value)} className={INPUT} />
              </Field>
            )}
            <Field label="Always send to a person" hint="These reviews skip the AI entirely">
              <Select
                label="Always send to a person"
                value={String(s.manualBelowStars)}
                onChange={(v) => set("manualBelowStars", Number(v))}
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
                <li key={t} className="flex items-start gap-3 text-[15px] text-white/75">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-emerald-400/12 text-emerald-300">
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
            <div className="border-b border-white/6 p-5">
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
              <div className="mt-4">
                <Segmented size="sm" label="Example review" value={sample} onChange={setSample} options={SAMPLES.map((x) => ({ value: x.id, label: x.label }))} />
              </div>
            </div>
            <div className="p-5">
              <div className="flex gap-3">
                <Avatar name={review.author} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{review.author}</span>
                    <Stars value={review.rating} className="size-3" />
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-white/70">{review.text}</p>
                </div>
              </div>
              {route.icon === "user" ? (
                <div className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/[0.07] p-4 text-sm text-white/70">
                  With these settings the AI doesn&apos;t draft a reply to this review. It goes straight to a person on your team.
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-sky/25 bg-sky/[0.07] p-4 shadow-[inset_0_1px_0_rgba(143,211,255,0.15)]">
                  <p className="flex items-center justify-between text-[13px]">
                    <span className="flex items-center gap-1.5 font-medium text-sky">
                      <Icon name="sparkle" className="size-3.5" />
                      Example reply
                    </span>
                    <span className="text-white/45">{wordCount(reply)} words</span>
                  </p>
                  <p className="mt-2 text-[15px] leading-relaxed whitespace-pre-line">{reply}</p>
                </div>
              )}
              <div className="mt-4 flex items-center justify-between gap-2 text-sm">
                <span className="text-white/45">What happens</span>
                <Badge tone={route.tone} icon={route.icon}>
                  {route.label}
                </Badge>
              </div>
            </div>
          </Panel>
          <p className="flex items-start gap-2 px-1 text-[13px] leading-relaxed text-white/40">
            <Icon name="info" className="mt-0.5 size-4 shrink-0" />
            Preview text comes from a simple template while the AI model is being set up. Real drafts will vary more.
          </p>
        </div>
      </div>

      {dirty && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:left-[272px]">
          <div className="popover animate-toast-in flex w-full max-w-xl items-center gap-3 rounded-full py-2 pr-2 pl-5">
            <span className="size-2 rounded-full bg-signal" />
            <span className="flex-1 text-sm">You have unsaved changes</span>
            <Button variant="ghost" size="sm" onClick={() => setS(saved)}>
              Discard
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon="check"
              onClick={() => {
                if (s.offerContact && !s.contactChannel.trim()) {
                  toast("Add a contact address, or turn off the contact invitation", "error");
                  return;
                }
                saveSettings(s);
              }}
            >
              Save changes
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
