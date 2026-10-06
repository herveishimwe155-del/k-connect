import type { Metadata } from "next";
import ConductorApp from "@/components/conductor/index.tsx";

export const metadata: Metadata = { title: "Conductor", robots: { index: false } };

export default function Page() {
  return <ConductorApp />;
}
