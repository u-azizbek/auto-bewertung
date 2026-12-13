import { Icon, Stars } from "./icons";
import { SignupLink } from "./login-link";

const POINTS = [
  "Replies in the reviewer's language",
  "Personal details masked",
  "You approve before it goes live",
];

export function Hero() {
  return (
    <section className="mx-auto grid max-w-[1240px] items-center gap-16 px-4 pt-14 pb-24 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:px-8 lg:pt-24 lg:pb-32">
      <div>
        <p className="inline-flex items-center gap-2.5 rounded-full border border-ink/10 bg-ink/5 px-4 py-2 text-sm text-brand">
          <span className="relative flex size-2">
            <span className="absolute inset-0 rounded-full bg-brand motion-safe:animate-ping-soft" />
            <span className="relative size-2 rounded-full bg-brand" />
          </span>
          Google review replies for multi-location businesses
        </p>
        <h1 className="mt-7 text-[40px] leading-[1.05] font-light tracking-tight text-balance sm:text-[52px]">
          Every review answered. Every location in one inbox.
        </h1>
        <p className="mt-6 max-w-[34rem] text-lg leading-relaxed text-ink/70">
          auto-bewertung uses AI to draft a reply to each new Google review, in the voice of the
          location it was left for. Your team checks the draft, adjusts it if needed and
          publishes it with one click.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <SignupLink size="lg" />
          <a
            href="#how-it-works"
            className="glass inline-flex h-13 items-center gap-2 rounded-full px-7 font-medium text-ink/90 transition hover:bg-ink/8"
          >
            See how it works
          </a>
        </div>
        <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-[15px] text-ink/60">
          {POINTS.map((p) => (
            <li key={p} className="flex items-center gap-2">
              <Icon name="check" className="size-4 text-brand" />
              {p}
            </li>
          ))}
        </ul>
      </div>
      <ReviewFlow />
    </section>
  );
}

const LOCATIONS = [
  { city: "Berlin", waiting: 3 },
  { city: "Hamburg", waiting: 2 },
  { city: "München", waiting: 1 },
  { city: "Köln", waiting: 4 },
];

// Reviews from each location flow through the AI into one inbox. Example data only.
function ReviewFlow() {
  return (
    <figure className="mx-auto w-full max-w-[560px]">
      <ul className="grid grid-cols-4 gap-2">
        {LOCATIONS.map((l) => (
          <li
            key={l.city}
            className="glass flex items-center justify-center gap-1.5 rounded-2xl bg-surface px-1.5 py-2.5 text-[13px] sm:text-sm"
          >
            <Icon name="pin" className="hidden size-4 shrink-0 text-brand sm:block" />
            <span className="truncate">{l.city}</span>
            <span className="hidden rounded-full bg-action/20 px-1.5 text-[13px] font-medium text-brand sm:inline">
              {l.waiting}
            </span>
          </li>
        ))}
      </ul>

      <svg aria-hidden viewBox="0 0 400 80" preserveAspectRatio="none" fill="none" className="block h-16 w-full">
        {[50, 150, 250, 350].map((x, i) => {
          const d = `M${x} 0 C ${x} 45, 200 35, 200 80`;
          return (
            <g key={x}>
              <path d={d} stroke="rgb(37 99 235 / 0.11)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              <path
                d={d}
                stroke="#2563eb"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray="4 36"
                vectorEffect="non-scaling-stroke"
                className="motion-safe:animate-flow"
                style={{ animationDelay: `${i * -0.7}s` }}
              />
            </g>
          );
        })}
      </svg>

      <div className="mx-auto flex w-fit items-center gap-2.5 rounded-full border border-brand/35 bg-ground px-4 py-2 text-sm shadow-[0_0_48px_-6px_rgba(37,99,235,0.26)]">
        <span className="grid size-6 place-items-center rounded-full bg-linear-to-br from-brand to-[#60a5fa] text-white">
          <Icon name="sparkle" className="size-3.5" />
        </span>
        Screened and drafted by AI
      </div>
      <div aria-hidden className="mx-auto h-7 w-px bg-linear-to-b from-brand/70 to-brand/0" />

      <div className="relative">
        <InboxCard />
        <div className="glass absolute -bottom-8 -left-3 hidden items-center gap-3 rounded-2xl bg-surface py-3 pr-5 pl-3 sm:flex">
          <span className="grid size-9 place-items-center rounded-full bg-brand/15 text-brand">
            <Icon name="check" className="size-4.5" />
          </span>
          <span className="text-sm leading-snug">
            <span className="block font-medium">Reply published to Google</span>
            <span className="text-ink/55">Hamburg · just now</span>
          </span>
        </div>
      </div>
      <figcaption className="mt-6 text-right text-[13px] text-ink/40 sm:mt-4">
        Illustration with example data
      </figcaption>
    </figure>
  );
}

function InboxCard() {
  return (
    <div className="glass rounded-[28px] bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">Review inbox</span>
        <span className="rounded-full bg-brand/15 px-3 py-1 text-[13px] text-brand">10 waiting for approval</span>
      </div>
      <div aria-hidden className="mt-4 flex gap-1 rounded-full bg-ink/5 p-1 text-[13px]">
        {["All locations", "Drafted", "Published"].map((t, i) => (
          <span
            key={t}
            className={`flex-1 truncate rounded-full px-2 py-1.5 text-center ${
              i === 0 ? "bg-ink/10 text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]" : "text-ink/50"
            }`}
          >
            {t}
          </span>
        ))}
      </div>

      <div className="mt-5 flex gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br from-brand/45 to-brand/10 text-sm font-medium">
          LS
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="font-medium">Lena S.</span>
            <Stars rating={4} />
          </div>
          <p className="text-[13px] text-ink/50">Berlin · 2 minutes ago</p>
          <p className="mt-2 text-[15px] leading-relaxed text-ink/85">
            Great bread and a really friendly team. The queue on Saturday morning was long, though.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[13px]">
            {["bread", "staff", "wait time"].map((t) => (
              <span key={t} className="rounded-full border border-ink/10 px-2.5 py-0.5 text-ink/60">
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-brand/25 bg-brand/[0.07] p-4 shadow-[inset_0_1px_0_rgba(37,99,235,0.06)]">
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="flex items-center gap-1.5 font-medium text-brand">
            <Icon name="sparkle" className="size-3.5" />
            AI draft
          </span>
          <span className="text-ink/55">Confidence: high</span>
        </div>
        <p className="mt-2 text-[15px] leading-relaxed">
          Thank you, Lena! We&apos;re so glad you enjoyed the bread and our team. Sorry about the
          Saturday queue, and thanks for telling us. We hope to see you again soon.
        </p>
      </div>

      <div aria-hidden className="mt-4 flex justify-end gap-2 text-sm font-medium">
        <span className="rounded-full border border-ink/15 px-4 py-2">Edit</span>
        <span className="rounded-full bg-action px-4 py-2 text-white shadow-[0_8px_24px_-8px_rgba(37,99,235,0.36)]">
          Approve &amp; publish
        </span>
      </div>
    </div>
  );
}
