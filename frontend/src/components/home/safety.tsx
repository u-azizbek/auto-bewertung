import { Icon, IconTile, type IconName } from "./icons";
import { SectionHeading } from "./section-heading";

const CHECKS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "shield",
    title: "Sensitive reviews go to a person",
    body: "Threats, legal language, heavy swearing and attempts to manipulate the AI skip the AI entirely.",
  },
  {
    icon: "lock",
    title: "Personal details stay private",
    body: "Names, emails, phone numbers and order numbers are masked before the AI sees the text, then put back into the reply.",
  },
  {
    icon: "pause",
    title: "Risky drafts are held back",
    body: "A draft that promises refunds, vouchers or discounts, or adds contact details you didn't provide, goes to manual review.",
  },
  {
    icon: "check",
    title: "Your team publishes, not the AI",
    body: "By default, every reply waits for someone on your team to approve it.",
  },
];

export function Safety() {
  return (
    <section id="safety" className="border-y border-ink/5 bg-subtle">
      <div className="mx-auto grid max-w-[1240px] gap-14 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:gap-20 lg:px-8 lg:py-32">
        <div>
          <SectionHeading
            title="Nothing goes public until you approve it"
            intro="A public reply speaks for your brand, so every review and every draft is checked on the way."
          />
          <ul className="mt-12 space-y-7">
            {CHECKS.map((c) => (
              <li key={c.title} className="flex gap-4">
                <IconTile name={c.icon} />
                <div>
                  <h3 className="text-lg font-medium">{c.title}</h3>
                  <p className="mt-1 leading-relaxed text-ink/60">{c.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <MaskingExample />
      </div>
    </section>
  );
}

function Pii({ children }: { children: React.ReactNode }) {
  return <mark className="rounded-md bg-action/20 px-1 whitespace-nowrap text-brand">{children}</mark>;
}

function Placeholder({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-md border border-brand/30 bg-brand/10 px-1.5 whitespace-nowrap font-mono text-[14px] text-brand">
      {children}
    </span>
  );
}

function MaskingExample() {
  return (
    <figure className="self-center">
      <div className="glass rounded-[28px] bg-surface p-6 sm:p-8">
        <p className="text-[13px] text-ink/50">Review as written</p>
        <p className="mt-2 text-lg leading-relaxed">
          Hi, I&apos;m <Pii>Anna Keller</Pii>. Please call me on <Pii>0170 555 0199</Pii> about{" "}
          <Pii>order Nr. AB-48213</Pii>.
        </p>

        <div className="my-6 flex items-center gap-3 text-[13px] text-brand">
          <span className="h-px flex-1 bg-linear-to-r from-brand/0 to-brand/50" />
          <span className="flex items-center gap-2 rounded-full border border-brand/30 bg-ground px-3 py-1.5">
            <Icon name="lock" className="size-3.5" />
            Masked before it reaches the AI
          </span>
          <span className="h-px flex-1 bg-linear-to-l from-brand/0 to-brand/50" />
        </div>

        <p className="text-[13px] text-ink/50">What the AI sees</p>
        <p className="mt-2 text-lg leading-loose">
          Hi, I&apos;m <Placeholder>[REVIEWER_1]</Placeholder>. Please call me on{" "}
          <Placeholder>[PHONE_1]</Placeholder> about <Placeholder>[ORDER_ID_1]</Placeholder>.
        </p>

        <div className="mt-7 flex items-start gap-3 rounded-2xl bg-ink/[0.04] p-4 text-[15px] text-ink/70">
          <Icon name="sparkle" className="mt-0.5 size-4 shrink-0 text-brand" />
          The reply can still greet Anna by name: the details are put back after the AI has
          written it.
        </div>
      </div>
      <figcaption className="mt-4 text-right text-[13px] text-ink/40">Example review</figcaption>
    </figure>
  );
}
