import type { Metadata } from "next";
import ParkSheet from "@/components/sheets/ParkSheet.tsx";
import { serverNetwork } from "@/lib/network-server.ts";

export const dynamicParams = false;

export function generateStaticParams() {
  return serverNetwork().parks.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: PageProps<"/park/[id]">): Promise<Metadata> {
  const { id } = await params;
  const p = serverNetwork().parks.find((x) => x.id === id);
  return p
    ? { title: `${p.name} bus park`, description: `Buses at ${p.name} bus park in Kigali right now, buses arriving soon and every route leaving from here.` }
    : {};
}

export default async function Page({ params }: PageProps<"/park/[id]">) {
  const { id } = await params;
  return <ParkSheet id={id} />;
}
