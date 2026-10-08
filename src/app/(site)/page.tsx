import type { Metadata } from "next";
import HomeContent from "@/components/site/HomeContent.tsx";
import { networkStats } from "@/site/network-stats.ts";

export const metadata: Metadata = {
  title: { absolute: "K-connect · Live buses in Kigali" },
  alternates: { canonical: "/" },
};

export default function Home() {
  return <HomeContent stats={networkStats()} />;
}
