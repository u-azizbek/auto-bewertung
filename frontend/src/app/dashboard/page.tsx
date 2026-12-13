import type { Metadata } from "next";

import { AccountMenu } from "./account-menu";
import { ReviewInbox } from "./review-inbox";

export const metadata: Metadata = {
  title: "Review inbox · auto-bewertung",
};

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10 space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">auto-bewertung</h1>
          <p className="text-sm text-neutral-500">
            Review inbox — AI drafts wait here for a human to approve.
          </p>
        </div>
        <AccountMenu />
      </header>
      <ReviewInbox />
    </main>
  );
}
