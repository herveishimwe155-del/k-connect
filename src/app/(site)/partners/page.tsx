import type { Metadata } from "next";
import PartnersContent from "@/components/site/PartnersContent.tsx";

export const metadata: Metadata = {
  title: "For partners",
  description: "For Ecofleet, bus operators and the City of Kigali: one live position feed puts every bus on the K-connect map, in four languages, at no cost.",
  alternates: { canonical: "/partners" },
};

export default function PartnersPage() {
  return <PartnersContent />;
}
