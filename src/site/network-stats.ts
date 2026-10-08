// Read on the server (at build time): counts and ids from the published bus network.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Network } from "@/core/types.ts";

let cached: Network | null = null;

export function readNetwork(): Network {
  cached ??= JSON.parse(readFileSync(join(process.cwd(), "public/data/network.json"), "utf8")) as Network;
  return cached;
}

export function networkStats() {
  const n = readNetwork();
  return { routes: n.routes.length, stops: n.stops.length, parks: n.parks.length };
}
