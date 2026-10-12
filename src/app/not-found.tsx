import type { Metadata } from "next";
import Oops from "@/components/Oops.tsx";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return <Oops kind="notFound" />;
}
