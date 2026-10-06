import type { Metadata } from "next";
import BusSheet from "@/components/sheets/BusSheet.tsx";

export const metadata: Metadata = { title: "Bus", robots: { index: false } };

export default async function Page({ params }: PageProps<"/bus/[id]">) {
  const { id } = await params;
  return <BusSheet id={decodeURIComponent(id)} />;
}
