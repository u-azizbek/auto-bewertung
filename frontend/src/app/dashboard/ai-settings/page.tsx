import type { Metadata } from "next";

import { AiSettingsView } from "./ai-settings-view";

export const metadata: Metadata = { title: "AI assistant" };

export default function Page() {
  return <AiSettingsView />;
}
