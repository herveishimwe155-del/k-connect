import type { Metadata } from "next";
import MyTrips from "@/components/rider/MyTrips.tsx";

export const metadata: Metadata = { title: "My trips", robots: { index: false } };

export default function Page() {
  return <MyTrips />;
}
