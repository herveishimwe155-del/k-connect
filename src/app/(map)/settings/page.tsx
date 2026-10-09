import type { Metadata } from "next";
import SettingsSheet from "@/components/sheets/SettingsSheet.tsx";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default function Page() {
  return <SettingsSheet />;
}
