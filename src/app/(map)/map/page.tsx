import type { Metadata } from "next";
import { Suspense } from "react";
import HomeSheet from "@/components/sheets/HomeSheet.tsx";

export const metadata: Metadata = {
  title: "Live map",
  alternates: { canonical: "/map" },
};

export default function MapHome() {
  return (
    <Suspense>
      <HomeSheet />
    </Suspense>
  );
}
