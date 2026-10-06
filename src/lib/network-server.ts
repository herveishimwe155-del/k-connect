// Build-time access to the bus network (used for static pages and their titles).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Network } from "@/core/types.ts";

let cached: Network | null = null;

export function serverNetwork(): Network {
  cached ??= JSON.parse(readFileSync(join(process.cwd(), "public", "data", "network.json"), "utf8")) as Network;
  return cached;
}
