// A rule-based stand-in for the AI drafter, so the dashboard has realistic replies before the
// real model is connected. Deterministic: the same review, settings and variant give the same text.

export type Tone = "friendly" | "professional" | "warm" | "formal";
export type ReplyLength = "short" | "standard" | "detailed";
export type Language = "de" | "en";
export type Sentiment = "positive" | "neutral" | "negative";

export const TOPICS = [
  "Bread & pastries",
  "Coffee",
  "Staff",
  "Wait time",
  "Prices",
  "Cleanliness",
  "Atmosphere",
  "Selection",
  "Opening hours",
] as const;
export type Topic = (typeof TOPICS)[number];

export interface AiSettings {
  autoPositive: boolean;
  autoNegative: boolean;
  tone: Tone;
  length: ReplyLength;
  replyLanguage: "match" | Language;
  mentionTopics: boolean;
  signOff: string;
  businessContext: string;
  avoidWords: string[];
  apologize: boolean;
  offerContact: boolean;
  contactChannel: string;
  manualBelowStars: number; // reviews at or below this rating always go to a person (0 = never)
}

export const DEFAULT_SETTINGS: AiSettings = {
  autoPositive: false,
  autoNegative: false,
  tone: "friendly",
  length: "standard",
  replyLanguage: "match",
  mentionTopics: true,
  signOff: "Ihr Team der Demo Bäckerei",
  businessContext:
    "Family-run bakery chain with four shops. Everything is baked fresh every morning; sourdough is our speciality.",
  avoidWords: ["refund", "discount", "Gutschein"],
  apologize: true,
  offerContact: true,
  contactChannel: "info@demo-baeckerei.de",
  manualBelowStars: 1,
};

interface ReplyInput {
  author: string;
  rating: number;
  language: Language;
  topics: readonly Topic[];
}

type Voice = "du" | "sie" | "en";

// Topics in the dative ("mit unserem Kaffee") for German, and as a noun phrase for English.
const TOPIC_PHRASE: Record<Topic, { de: string; en: string }> = {
  "Bread & pastries": { de: "unserem Brot und Gebäck", en: "our bread and pastries" },
  Coffee: { de: "unserem Kaffee", en: "our coffee" },
  Staff: { de: "unserem Team", en: "our team" },
  "Wait time": { de: "der Wartezeit", en: "the wait" },
  Prices: { de: "unseren Preisen", en: "our prices" },
  Cleanliness: { de: "der Sauberkeit", en: "how clean the shop was" },
  Atmosphere: { de: "der Atmosphäre", en: "the atmosphere" },
  Selection: { de: "unserer Auswahl", en: "our selection" },
  "Opening hours": { de: "unseren Öffnungszeiten", en: "our opening hours" },
};

const GREETING: Record<Tone, { de: string; en: string }> = {
  friendly: { de: "Hallo {n},", en: "Hi {n}," },
  professional: { de: "Hallo {n},", en: "Hello {n}," },
  warm: { de: "Hey {n},", en: "Hey {n}," },
  formal: { de: "Guten Tag {n},", en: "Dear {n}," },
};

type Bank = Record<Voice, string[]>;

const THANKS: Record<Sentiment, Bank> = {
  positive: {
    du: ["vielen Dank für deine tolle Bewertung!", "danke, dass du dir die Zeit für so nette Worte genommen hast!"],
    sie: ["vielen Dank für Ihre freundliche Bewertung.", "herzlichen Dank für Ihr positives Feedback."],
    en: ["thank you so much for the lovely review!", "thanks for taking the time to share your experience."],
  },
  neutral: {
    du: ["danke für dein ehrliches Feedback.", "vielen Dank, dass du uns deine Eindrücke schilderst."],
    sie: ["vielen Dank für Ihr ehrliches Feedback.", "danke, dass Sie uns Ihre Eindrücke schildern."],
    en: ["thank you for your honest feedback.", "thanks for sharing how your visit went."],
  },
  negative: {
    du: ["danke, dass du uns von deinem Besuch erzählst.", "danke, dass du uns das offen schreibst."],
    sie: ["vielen Dank, dass Sie uns von Ihrem Besuch berichten.", "danke, dass Sie uns das so offen mitteilen."],
    en: ["thank you for telling us about your visit.", "thanks for letting us know about this."],
  },
};

const TOPIC_LINE: Record<"praise" | "sorry" | "noted", Bank> = {
  praise: {
    du: ["Schön zu hören, dass du mit {t} so zufrieden warst."],
    sie: ["Es freut uns sehr, dass Sie mit {t} zufrieden waren."],
    en: ["We're so glad you were happy with {t}."],
  },
  sorry: {
    du: ["Es tut uns leid, dass du mit {t} nicht zufrieden warst."],
    sie: ["Es tut uns leid, dass Sie mit {t} nicht zufrieden waren."],
    en: ["We're sorry {t} didn't live up to your expectations."],
  },
  noted: {
    du: ["Dein Hinweis zu {t} ist bei uns angekommen."],
    sie: ["Ihren Hinweis zu {t} nehmen wir ernst."],
    en: ["We've taken note of your feedback about {t}."],
  },
};

const EXTRA: Record<"positive" | "negative", Bank> = {
  positive: {
    du: ["Wir backen jeden Morgen frisch, und es freut uns, dass man das schmeckt."],
    sie: ["Unser Team gibt jeden Tag sein Bestes, und solches Feedback freut uns besonders."],
    en: ["Our team puts a lot of care into every bake, so this means a lot to us."],
  },
  negative: {
    du: ["Wir haben das direkt an das Team weitergegeben und schauen uns das genau an."],
    sie: ["Wir haben Ihr Feedback an das Team weitergegeben und kümmern uns darum."],
    en: ["We've shared this with the team and are looking into it."],
  },
};

const CONTACT: Bank = {
  du: ["Schreib uns gern an {c}, damit wir das klären können."],
  sie: ["Bitte melden Sie sich unter {c}, damit wir das klären können."],
  en: ["Please get in touch at {c} so we can make this right."],
};

const CLOSING: Record<"positive" | "negative", Bank> = {
  positive: {
    du: ["Bis zum nächsten Mal!", "Wir freuen uns auf deinen nächsten Besuch!"],
    sie: ["Wir freuen uns auf Ihren nächsten Besuch.", "Bis zum nächsten Mal in unserer Bäckerei."],
    en: ["Hope to see you again soon!", "Looking forward to your next visit!"],
  },
  negative: {
    du: ["Wir hoffen, dich bald wieder bei uns begrüßen zu dürfen."],
    sie: ["Wir würden uns freuen, Sie bald wieder begrüßen zu dürfen."],
    en: ["We hope to welcome you back soon."],
  },
};

export function sentimentOf(rating: number): Sentiment {
  return rating >= 4 ? "positive" : rating === 3 ? "neutral" : "negative";
}

const pick = (list: string[], variant: number) => list[variant % list.length];
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function composeReply(review: ReplyInput, s: AiSettings, variant = 0): string {
  const lang: Language = s.replyLanguage === "match" ? review.language : s.replyLanguage;
  const voice: Voice = lang === "en" ? "en" : s.tone === "friendly" || s.tone === "warm" ? "du" : "sie";
  const sentiment = sentimentOf(review.rating);
  const mood = sentiment === "positive" ? "positive" : "negative";
  const name = review.author.split(" ")[0];
  const topic = review.topics[variant % Math.max(review.topics.length, 1)];

  const greeting = GREETING[s.tone][lang].replace("{n}", name);
  const sentences: string[] = [];

  if (s.mentionTopics && topic) {
    const kind = sentiment === "positive" ? "praise" : s.apologize ? "sorry" : "noted";
    sentences.push(pick(TOPIC_LINE[kind][voice], variant).replace("{t}", TOPIC_PHRASE[topic][lang]));
  }
  if (s.length === "detailed") sentences.push(pick(EXTRA[mood][voice], variant));
  if (sentiment !== "positive" && s.offerContact && s.contactChannel.trim()) {
    sentences.push(pick(CONTACT[voice], variant).replace("{c}", s.contactChannel.trim()));
  }
  if (s.length !== "short") sentences.push(pick(CLOSING[mood][voice], variant));

  const avoid = s.avoidWords.map((w) => w.trim().toLowerCase()).filter(Boolean);
  const kept = sentences.filter((line) => !avoid.some((w) => line.toLowerCase().includes(w)));
  const body = [`${greeting} ${pick(THANKS[sentiment][voice], variant)}`, ...kept.slice(0, s.length === "short" ? 1 : 4)];

  const text = body.map((line, i) => (i === 0 ? line : capitalize(line))).join(" ");
  return s.signOff.trim() ? `${text}\n\n${s.signOff.trim()}` : text;
}

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
