import type { Metadata } from "next";
import { Suspense } from "react";
import SimpleTrip from "@/components/SimpleTrip.tsx";

export const metadata: Metadata = {
  title: "Where to?",
  description: "Type where you're going in Kigali: the nearest bus stop, which bus to take, where it is now, when it comes and the fare. No map needed.",
};

export default function Page() {
  return (
    <Suspense>
      <SimpleTrip />
    </Suspense>
  );
}
