import type { Metadata } from "next";

import { LocationsView } from "./locations-view";

export const metadata: Metadata = { title: "Locations" };

export default function Page() {
  return <LocationsView />;
}
