import type { Metadata } from "next";

import { PageHeader } from "@/components/dashboard/ui";

import { LivePipeline } from "./live-pipeline";

export const metadata: Metadata = { title: "Live pipeline" };

/** Developer page: real reviews from the API, to test the AI pipeline end to end. */
export default function PipelinePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Live pipeline"
        description="Developer view. Send a test review through the real backend pipeline and approve the result. Uses the API, not demo data."
      />
      <LivePipeline />
    </div>
  );
}
