import type { Metadata } from "next";
import { Suspense } from "react";
import BookSeat from "@/components/BookSeat.tsx";

export const metadata: Metadata = { title: "Book a seat", robots: { index: false } };

export default function Page() {
  return (
    <Suspense>
      <BookSeat />
    </Suspense>
  );
}
