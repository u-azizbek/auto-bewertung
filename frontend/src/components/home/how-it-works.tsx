import { IconTile, type IconName } from "./icons";
import { SectionHeading } from "./section-heading";

const STEPS: { icon: IconName; title: string; body: string }[] = [
  {
    icon: "inbox",
    title: "Reviews arrive in one inbox",
    body: "New Google reviews from all your locations are collected in one place.",
  },
  {
    icon: "shield",
    title: "Each review is screened",
    body: "Threats, legal topics and abuse go straight to a person. Personal details are masked in the rest.",
  },
  {
    icon: "sparkle",
    title: "AI drafts the reply",
    body: "A language model writes in the review's language, with the tone and facts of that location.",
  },
  {
    icon: "check",
    title: "You approve and publish",
    body: "Read the draft, change anything you like and publish it back to Google.",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="border-y border-ink/5 bg-subtle">
      <div className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
        <SectionHeading
          title="From new review to published reply in four steps"
          intro="The AI does the writing. Your team keeps the final say."
        />
        <ol className="relative mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <span
            aria-hidden
            className="absolute top-[52px] right-[12%] left-[12%] hidden h-px bg-linear-to-r from-brand/0 via-brand/50 to-brand/0 lg:block"
          />
          {STEPS.map((step) => (
            <li key={step.title} className="glass relative rounded-3xl bg-surface p-7">
              <IconTile name={step.icon} />
              <h3 className="mt-6 text-lg font-medium">{step.title}</h3>
              <p className="mt-2 leading-relaxed text-ink/60">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
