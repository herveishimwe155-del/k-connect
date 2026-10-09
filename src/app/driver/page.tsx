import type { Metadata } from "next";
import { DriverApp } from "@/components/staff/index.tsx";

export const metadata: Metadata = { title: "Driver", robots: { index: false } };

export default function Page() {
  return <DriverApp />;
}
