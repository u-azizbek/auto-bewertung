import { ReviewInbox } from "./review-inbox";

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10 space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">auto-bewertung</h1>
        <p className="text-sm text-neutral-500">
          Review inbox — AI drafts wait here for a human to approve.
        </p>
      </header>
      <ReviewInbox />
    </main>
  );
}
