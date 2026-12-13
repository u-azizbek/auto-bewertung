import { Icon, IconTile, type IconName } from "./icons";
import { SectionHeading } from "./section-heading";

export function Features() {
  return (
    <section id="features" className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
      <SectionHeading
        title="Built for teams that look after many locations"
        intro="One place for every review, with replies that still sound like the shop around the corner."
      />
      <div className="mt-14 grid gap-4 lg:grid-cols-3">
        <Card
          icon="inbox"
          title="Every location in one inbox"
          body="Stop switching between business profiles. See what is waiting at each location and work through it in one list."
          className="lg:col-span-2"
        >
          <LocationBars />
        </Card>
        <Card
          icon="voice"
          title="A voice for each location"
          body="Pick a persona per location and give it the facts it may mention."
        >
          <Personas />
        </Card>
        <Card
          icon="globe"
          title="Replies in the reviewer's language"
          body="A German review gets a German reply, an English review an English one."
        >
          <LanguagePair />
        </Card>
        <Card
          icon="pulse"
          title="Sentiment and topics on every review"
          body="Each draft also records how positive the review is and what it is about, so you can see what customers talk about at each location."
          className="lg:col-span-2"
        >
          <SentimentScale />
        </Card>
      </div>
      <p className="mt-4 text-right text-[13px] text-ink/40">Cards show example data</p>
    </section>
  );
}

function Card({
  icon,
  title,
  body,
  className = "",
  children,
}: {
  icon: IconName;
  title: string;
  body: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <article className={`glass flex flex-col gap-7 rounded-3xl bg-surface p-7 sm:p-8 ${className}`}>
      <div className="flex gap-4">
        <IconTile name={icon} />
        <div>
          <h3 className="text-lg font-medium">{title}</h3>
          <p className="mt-1.5 leading-relaxed text-ink/60">{body}</p>
        </div>
      </div>
      <div className="mt-auto">{children}</div>
    </article>
  );
}

const LOCATIONS = [
  { name: "Köln Ehrenfeld", waiting: 4 },
  { name: "Berlin Mitte", waiting: 3 },
  { name: "Hamburg Altona", waiting: 2 },
  { name: "München Süd", waiting: 1 },
];

function LocationBars() {
  const max = Math.max(...LOCATIONS.map((l) => l.waiting));
  return (
    <ul className="space-y-2.5">
      {LOCATIONS.map((l) => (
        <li
          key={l.name}
          className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl bg-ink/[0.03] px-4 py-3 text-[15px]"
        >
          <span className="flex items-center gap-2 truncate">
            <Icon name="pin" className="size-4 shrink-0 text-brand" />
            {l.name}
          </span>
          <span className="h-2 rounded-full bg-ink/8">
            <span
              className="block h-full rounded-full bg-linear-to-r from-brand/50 to-brand shadow-[0_0_16px_rgba(37,99,235,0.24)]"
              style={{ width: `${(l.waiting / max) * 100}%` }}
            />
          </span>
          <span className="text-ink/60">{l.waiting} waiting</span>
        </li>
      ))}
    </ul>
  );
}

const PERSONAS = [
  { name: "Store manager", tone: "Warm, personal and concise" },
  { name: "Customer success", tone: "Professional and solution-oriented" },
  { name: "Formal", tone: "Polite, uses “Sie” in German" },
];

function Personas() {
  return (
    <ul className="space-y-2">
      {PERSONAS.map((p, i) => (
        <li
          key={p.name}
          className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
            i === 0 ? "border-brand/40 bg-brand/[0.08]" : "border-ink/8 bg-ink/[0.02]"
          }`}
        >
          <span
            className={`grid size-4 shrink-0 place-items-center rounded-full border ${
              i === 0 ? "border-brand" : "border-ink/25"
            }`}
          >
            {i === 0 && <span className="size-2 rounded-full bg-brand" />}
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-medium">{p.name}</span>
            <span className="block text-[13px] text-ink/55">{p.tone}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function LanguagePair() {
  return (
    <div className="space-y-2.5 text-[15px]">
      <div className="mr-8 rounded-2xl rounded-bl-md bg-ink/[0.06] px-4 py-3">
        <span className="text-[13px] text-ink/50">Review · German</span>
        <p className="mt-1">Leckere Brötchen, aber samstags eine lange Schlange.</p>
      </div>
      <div className="ml-8 rounded-2xl rounded-br-md border border-brand/25 bg-brand/[0.08] px-4 py-3">
        <span className="flex items-center gap-1.5 text-[13px] text-brand">
          <Icon name="sparkle" className="size-3.5" />
          Reply · German
        </span>
        <p className="mt-1">Danke, Lena! Schön, dass dir die Brötchen geschmeckt haben.</p>
      </div>
    </div>
  );
}

const TOPICS = ["service", "wait time", "quality", "friendliness", "cleanliness", "price"];

function SentimentScale() {
  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] sm:items-end">
      <div>
        <div className="flex justify-between text-[13px] text-ink/50">
          <span>Negative</span>
          <span>Positive</span>
        </div>
        <div className="relative mt-2 h-3 rounded-full bg-linear-to-r from-[#93c5fd] via-brand/60 to-brand">
          <span className="absolute top-1/2 left-[80%] size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand bg-white shadow-[0_2px_8px_rgba(37,99,235,0.35)]" />
        </div>
        <p className="mt-3 text-[15px] text-ink/70">
          Lena S., Berlin: <span className="text-brand">+0.6, mostly positive</span>
        </p>
      </div>
      <ul className="flex flex-wrap gap-2 text-[13px]">
        {TOPICS.map((t, i) => (
          <li
            key={t}
            className={`rounded-full border px-3 py-1 ${
              i < 2 ? "border-brand/40 bg-brand/10 text-brand" : "border-ink/10 text-ink/60"
            }`}
          >
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}
