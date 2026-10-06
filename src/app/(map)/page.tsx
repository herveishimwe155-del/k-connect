import { Suspense } from "react";
import HomeSheet from "@/components/sheets/HomeSheet.tsx";

export default function Home() {
  return (
    <Suspense>
      <HomeSheet />
    </Suspense>
  );
}
