import type { Metadata } from "next";
import { AgentApp } from "@/components/staff/index.tsx";

export const metadata: Metadata = { title: "Bus park agent", robots: { index: false } };

export default function Page() {
  return <AgentApp />;
}
