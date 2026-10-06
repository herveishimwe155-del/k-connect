import type { Metadata } from "next";
import RoutesSheet from "@/components/sheets/RoutesSheet.tsx";

export const metadata: Metadata = { title: "All Kigali bus routes", description: "Every Kigali bus route with its fare and how often it runs." };

export default function Page() {
  return <RoutesSheet />;
}
