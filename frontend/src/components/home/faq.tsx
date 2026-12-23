import { Icon } from "./icons";
import { SectionHeading } from "./section-heading";

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: "Does the AI publish replies on its own?",
    a: "No. By default every draft waits in your inbox until someone on your team approves it. You can edit the text, ask for a new draft, or mark a review as needing no reply.",
  },
  {
    q: "Which reviews does it work with?",
    a: "Google reviews from the business profiles you connect. New reviews are collected for each location and show up in one shared inbox.",
  },
  {
    q: "What languages can it reply in?",
    a: "The reply is written in the language of the review, so a German review gets a German reply and an English review an English one.",
  },
  {
    q: "Can each location sound different?",
    a: "Yes. Every location has its own persona, such as a friendly store manager or a more formal tone, plus the facts the reply is allowed to mention.",
  },
  {
    q: "What happens to personal details in a review?",
    a: "Names, emails, phone numbers and order numbers are masked before the text reaches the AI and put back into the reply afterwards. Reviews with threats or legal language skip the AI and go straight to a person.",
  },
  {
    q: "How do I get started?",
    a: "Create an account with your email or Google, add your locations, and new reviews start arriving in your inbox with a draft reply ready to check.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-[1240px] px-4 py-24 sm:px-6 lg:px-8 lg:py-32">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <SectionHeading
          title="Questions, answered"
          intro="What teams usually ask before they connect their first location."
        />
        <div className="glass divide-y divide-ink/8 rounded-[28px] bg-surface px-6 sm:px-8">
          {QUESTIONS.map((item, i) => (
            <details key={item.q} name="faq" open={i === 0} className="group py-2">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-xl py-4 text-left text-lg font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                {item.q}
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/10 text-brand transition-transform duration-200 group-open:rotate-45">
                  <Icon name="plus" className="size-4" />
                </span>
              </summary>
              <p className="pr-12 pb-5 leading-relaxed text-ink/60">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
