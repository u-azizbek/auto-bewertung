import type { Metadata } from "next";

import { AppShell } from "@/components/dashboard/shell";
import { DashboardProvider } from "@/components/dashboard/store";

export const metadata: Metadata = {
  title: { template: "%s · auto-bewertung", default: "Dashboard · auto-bewertung" },
};

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <DashboardProvider>
      <AppShell>{children}</AppShell>
    </DashboardProvider>
  );
}
