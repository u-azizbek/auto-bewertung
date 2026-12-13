import type { Metadata } from "next";

import { InsightsView } from "./insights-view";

export const metadata: Metadata = { title: "Customer sentiment" };

export default function Page() {
  return <InsightsView />;
}
