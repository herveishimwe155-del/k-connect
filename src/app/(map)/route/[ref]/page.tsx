import type { Metadata } from "next";
import { Suspense } from "react";
import RouteSheet from "@/components/sheets/RouteSheet.tsx";
import { serverNetwork } from "@/lib/network-server.ts";

export const dynamicParams = false;

export function generateStaticParams() {
  return serverNetwork().routes.map((r) => ({ ref: r.ref }));
}

export async function generateMetadata({ params }: PageProps<"/route/[ref]">): Promise<Metadata> {
  const { ref } = await params;
  const r = serverNetwork().routes.find((x) => x.ref === ref);
  return r
    ? {
        title: `Bus ${r.ref} ${r.name}`,
        description: `Kigali bus route ${r.ref} (${r.name}, ${r.operator})${r.fare ? `, fare ${r.fare} RWF` : ""}: every stop and the buses on the route right now.`,
      }
    : {};
}

export default async function Page({ params }: PageProps<"/route/[ref]">) {
  const { ref } = await params;
  return (
    <Suspense>
      <RouteSheet refId={ref} />
    </Suspense>
  );
}
