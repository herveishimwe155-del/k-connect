import type { Metadata } from "next";
import ConductorsContent from "@/components/site/ConductorsContent.tsx";

export const metadata: Metadata = {
  title: "For conductors",
  description: "Share your bus's position with one tap so passengers know it is coming. Free, about 1 MB of data per hour, any Android phone.",
  alternates: { canonical: "/conductors" },
};

export default function ConductorsPage() {
  return <ConductorsContent />;
}
