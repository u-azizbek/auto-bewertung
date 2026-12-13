import type { Metadata } from "next";

import { Overview } from "./overview";

export const metadata: Metadata = { title: { absolute: "Overview · auto-bewertung" } };

export default function DashboardPage() {
  return <Overview />;
}
