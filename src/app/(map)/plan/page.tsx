import type { Metadata } from "next";
import { Suspense } from "react";
import PlanSheet from "@/components/sheets/PlanSheet.tsx";

export const metadata: Metadata = { title: "Plan a bus trip in Kigali", description: "Which Kigali bus to take from A to B, with changes, walking and fares." };

export default function Page() {
  return (
    <Suspense>
      <PlanSheet />
    </Suspense>
  );
}
