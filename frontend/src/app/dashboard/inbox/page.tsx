import type { Metadata } from "next";

import { InboxView } from "./inbox-view";

export const metadata: Metadata = { title: "Review inbox" };

export default function Page() {
  return <InboxView />;
}
