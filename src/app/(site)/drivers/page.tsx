import type { Metadata } from "next";
import DriversContent from "@/components/site/DriversContent.tsx";

export const metadata: Metadata = {
  title: "For drivers and bus park agents",
  description: "Drivers share their bus hands-free with one tap at the bus park; agents record departures and keep the park board up to date. Free, about 1 MB of data per hour.",
  alternates: { canonical: "/drivers" },
};

export default function DriversPage() {
  return <DriversContent />;
}
