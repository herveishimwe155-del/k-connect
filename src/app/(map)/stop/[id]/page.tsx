import type { Metadata } from "next";
import StopSheet from "@/components/sheets/StopSheet.tsx";
import { serverNetwork } from "@/lib/network-server.ts";

export const dynamicParams = false;

export function generateStaticParams() {
  return serverNetwork().stops.map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: PageProps<"/stop/[id]">): Promise<Metadata> {
  const { id } = await params;
  const net = serverNetwork();
  const s = net.stops.find((x) => x.id === id);
  if (!s) return {};
  const i = net.stops.indexOf(s);
  const refs = [...new Set(net.patterns.filter((p) => p.stops.includes(i)).map((p) => p.ref))].join(", ");
  return {
    title: `${s.approx ? `Near ${s.name}` : s.name} bus stop`,
    description: `Next buses at ${s.name}, Kigali (routes ${refs}). Live minutes and how often each route runs.`,
  };
}

export default async function Page({ params }: PageProps<"/stop/[id]">) {
  const { id } = await params;
  return <StopSheet id={id} />;
}
