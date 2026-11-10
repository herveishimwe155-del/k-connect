// The live snapshot (public.kc_live) turned into buses. Shared by the app and the server functions,
// so a rider sees the same buses on the map and in an SMS reply.
import { estimatedVehicle } from "./demo-sim.ts";
import { pointAt } from "./geo.ts";
import type { NetIndex } from "./network.ts";
import type { Crowding, Vehicle } from "./vehicles.ts";

// [id, pattern, along, speed, updated (or departed, for agent rows), source, crowding, riders, plate]
export type LiveRow = [string, string, number, number, number, "conductor" | "passenger" | "feed" | "agent", Crowding | null, number, string | null, (number | null)?];
export interface LiveResponse {
  t: number;
  v: LiveRow[];
}

export function toVehicles(ix: NetIndex, res: LiveResponse, receivedAt: number): Vehicle[] {
  const skew = receivedAt - res.t; // server clock → this device's clock
  const out: Vehicle[] = [];
  for (const [id, pid, along, speed, updated, source, crowding, riders, plate, endK] of res.v) {
    const g = ix.patterns.get(pid);
    if (!g) continue;
    if (source === "agent") {
      // a departure recorded at the bus park: placed by the usual speed (recomputed every frame in computeFleet)
      const e = estimatedVehicle(g, id, updated + skew, receivedAt, { crowding, plate });
      if (e) out.push(e);
      continue;
    }
    const at = pointAt(g.line, g.cum, along);
    out.push({
      id,
      kind: "live",
      source: source as "conductor" | "passenger" | "feed",
      patternId: pid,
      ref: g.pattern.ref,
      along,
      pos: at.pos,
      heading: at.heading,
      speed,
      updatedAt: updated + skew,
      status: speed < 0.7 ? "atStop" : "moving",
      crowding,
      riders,
      plate,
      endK: endK ?? null,
    });
  }
  return out;
}
