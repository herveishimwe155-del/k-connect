// Deterministic demo buses: every phone and the server compute the same buses from the
// clock, so demo buses need no server. Clearly labelled "DEMO" everywhere in the UI.
import { pointAt } from "./geo.ts";
import type { NetIndex } from "./network.ts";
import {
  DWELL_S,
  SERVICE_END_S,
  SERVICE_START_S,
  bandAt,
  headwayMin,
  kigaliDay,
  kigaliSeconds,
  kigaliToMs,
  speedMs,
} from "./service.ts";
import type { PatternGeo } from "./types.ts";
import type { Vehicle } from "./vehicles.ts";

/** Minutes a bus waits at the first stop (bus park) before leaving. */
const LAYOVER_MAX_S = 8 * 60;
/** Seconds a bus stays visible at its final stop. */
const ARRIVED_LINGER_S = 60;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface Trip {
  k: number;
  depart: number; // local seconds of day
  /** arrival offsets (s after departure) at each stop */
  arr: number[];
  layover: number;
}

const cache = new Map<string, Trip[]>();

/** All demo trips of a pattern on one local day (cached). */
export function tripsForDay(g: PatternGeo, day: number): Trip[] {
  const key = `${g.pattern.id}:${day}`;
  const hit = cache.get(key);
  if (hit) return hit;
  if (cache.size > 400) cache.clear();
  const p = g.pattern;
  const trips: Trip[] = [];
  const firstHw = headwayMin(g.route.headway, bandAt(SERVICE_START_S))! * 60;
  let t = SERVICE_START_S + (hash(p.id) % firstHw);
  let k = 0;
  while (t <= SERVICE_END_S) {
    const hw = (headwayMin(g.route.headway, bandAt(t)) ?? 30) * 60;
    // ±12% speed variation per trip, stable for the day
    const jitter = 0.88 + ((hash(`${p.id}:${day}:${k}`) % 1000) / 1000) * 0.24;
    const v = speedMs(g.route, t) * jitter;
    const arr: number[] = [0];
    for (let i = 1; i < p.stops.length; i++) {
      arr.push(arr[i - 1] + (p.dists[i] - p.dists[i - 1]) / v + (i > 1 ? DWELL_S : 0));
    }
    trips.push({ k, depart: t, arr, layover: Math.min(LAYOVER_MAX_S, hw * 0.8) });
    t += hw;
    k++;
  }
  cache.set(key, trips);
  return trips;
}

/** Where a demo trip's bus is `tau` seconds after departure. */
function placeOnTrip(g: PatternGeo, trip: Trip, tau: number): { along: number; status: Vehicle["status"]; speed: number } {
  const p = g.pattern;
  if (tau < 0) return { along: p.dists[0], status: "layover", speed: 0 };
  const last = trip.arr.length - 1;
  if (tau >= trip.arr[last]) return { along: p.dists[last], status: "atStop", speed: 0 };
  // find the leg: leaves stop i at arr[i] (+ dwell for i>0), reaches stop i+1 at arr[i+1]
  let i = 0;
  while (i < last && trip.arr[i + 1] <= tau) i++;
  const leave = trip.arr[i] + (i > 0 ? DWELL_S : 0);
  if (tau < leave) return { along: p.dists[i], status: "atStop", speed: 0 };
  const legT = trip.arr[i + 1] - leave;
  const f = legT > 0 ? (tau - leave) / legT : 1;
  const speed = legT > 0 ? (p.dists[i + 1] - p.dists[i]) / legT : 0;
  return { along: p.dists[i] + f * (p.dists[i + 1] - p.dists[i]), status: "moving", speed };
}

/** Demo buses on the road at `now` (epoch ms). Patterns in `suppress` are skipped. */
export function demoVehicles(ix: NetIndex, now: number, suppress?: Set<string>): Vehicle[] {
  const out: Vehicle[] = [];
  const sec = kigaliSeconds(now);
  const today = kigaliDay(now);
  for (const g of ix.patternList) {
    if (suppress?.has(g.pattern.id)) continue;
    // trips that started yesterday may still be running just after midnight (not with 23:00 end, but safe)
    for (const day of sec < 3 * 3600 ? [today - 1, today] : [today]) {
      const base = day === today ? sec : sec + 86400;
      for (const trip of tripsForDay(g, day)) {
        const tau = base - trip.depart;
        const end = trip.arr[trip.arr.length - 1] + ARRIVED_LINGER_S;
        if (tau < -trip.layover || tau > end) continue;
        const { along, status, speed } = placeOnTrip(g, trip, tau);
        const at = pointAt(g.line, g.cum, along);
        const departs = kigaliToMs(day, trip.depart);
        out.push({
          id: `demo-${g.pattern.id}-${day}-${trip.k}`,
          kind: "demo",
          patternId: g.pattern.id,
          ref: g.pattern.ref,
          along,
          pos: at.pos,
          heading: at.heading,
          speed,
          updatedAt: now,
          status,
          crowding: (["many", "some", "full"] as const)[hash(`${g.pattern.id}:${day}:${trip.k}:c`) % 3],
          arrivals: trip.arr.map((a) => departs + a * 1000),
          departs,
        });
      }
    }
  }
  return out;
}

/**
 * A bus a bus park agent saw leave at `departMs`: placed along its route at the usual speed for that
 * time of day (no live GPS). Gone once it should have reached the end of the route.
 */
export function estimatedVehicle(
  g: PatternGeo,
  id: string,
  departMs: number,
  now: number,
  extra: { crowding?: Vehicle["crowding"]; plate?: string | null } = {},
): Vehicle | null {
  const p = g.pattern;
  const v = speedMs(g.route, kigaliSeconds(departMs));
  const arr: number[] = [0];
  for (let i = 1; i < p.stops.length; i++) arr.push(arr[i - 1] + (p.dists[i] - p.dists[i - 1]) / v + (i > 1 ? DWELL_S : 0));
  const trip: Trip = { k: 0, depart: 0, arr, layover: 0 };
  const tau = (now - departMs) / 1000;
  if (tau > arr[arr.length - 1] + ARRIVED_LINGER_S) return null;
  const { along, status, speed } = placeOnTrip(g, trip, Math.max(0, tau));
  const at = pointAt(g.line, g.cum, along);
  return {
    id,
    kind: "estimated",
    source: "agent",
    patternId: p.id,
    ref: p.ref,
    along,
    pos: at.pos,
    heading: at.heading,
    speed,
    updatedAt: now,
    status,
    crowding: extra.crowding ?? null,
    plate: extra.plate ?? null,
    arrivals: arr.map((a) => departMs + a * 1000),
    departs: departMs,
  };
}

/** Next demo departures of a pattern from its first stop after `now` (epoch ms). */
export function demoDepartures(g: PatternGeo, now: number, count = 3): number[] {
  const day = kigaliDay(now);
  const out: number[] = [];
  for (const d of [day, day + 1]) {
    for (const t of tripsForDay(g, d)) {
      const ms = kigaliToMs(d, t.depart);
      if (ms >= now) out.push(ms);
      if (out.length >= count) return out;
    }
  }
  return out;
}
