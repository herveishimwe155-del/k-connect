// Stop boards ("next buses here") and bus park boards.
import { haversine } from "./geo.ts";
import { etaSeconds, extrapolate } from "./eta.ts";
import type { NetIndex } from "./network.ts";
import { bandAt, headwayMin, kigaliSeconds } from "./service.ts";
import type { PatternGeo } from "./types.ts";
import { lastStopK, type Vehicle } from "./vehicles.ts";

export interface Arrival {
  vehicle: Vehicle;
  seconds: number;
}

export interface BoardRow {
  pattern: PatternGeo;
  /** index of this stop within the pattern */
  k: number;
  arrivals: Arrival[];
  /** current minutes between buses, null when the service is closed */
  headway: number | null;
}

function byPattern(vehicles: Vehicle[]): Map<string, Vehicle[]> {
  const m = new Map<string, Vehicle[]>();
  for (const v of vehicles) m.set(v.patternId, [...(m.get(v.patternId) ?? []), v]);
  return m;
}

/** Buses that can be boarded at a stop, soonest first. Pass only the vehicles allowed to give times. */
export function stopBoard(ix: NetIndex, stopIdx: number, vehicles: Vehicle[], now: number, maxPerRow = 3): BoardRow[] {
  const groups = byPattern(vehicles);
  const band = bandAt(kigaliSeconds(now));
  const rows: BoardRow[] = [];
  for (const { pattern: g, k } of ix.servesStop[stopIdx] ?? []) {
    if (k === g.pattern.stops.length - 1) continue; // terminates here: nothing to board
    const arrivals: Arrival[] = [];
    for (const v of groups.get(g.pattern.id) ?? []) {
      if (k >= lastStopK(v, g.pattern.stops.length)) continue; // this bus stops before here
      const s = etaSeconds(v, g, k, now);
      if (s != null) arrivals.push({ vehicle: v, seconds: s });
    }
    arrivals.sort((a, b) => a.seconds - b.seconds);
    rows.push({ pattern: g, k, arrivals: arrivals.slice(0, maxPerRow), headway: headwayMin(g.route.headway, band) });
  }
  rows.sort((a, b) => {
    const as = a.arrivals[0]?.seconds ?? Infinity;
    const bs = b.arrivals[0]?.seconds ?? Infinity;
    if (as !== bs) return as - bs;
    return a.pattern.pattern.ref.localeCompare(b.pattern.pattern.ref, "en", { numeric: true });
  });
  return rows;
}

export interface ParkBoard {
  /** buses inside the park now, grouped by where they go next */
  here: { pattern: PatternGeo; vehicles: Vehicle[] }[];
  hereCount: number;
  /** buses due at the park within the window */
  arriving: { vehicle: Vehicle; pattern: PatternGeo; seconds: number }[];
  /** routes that start at this park, with the current frequency */
  departures: { pattern: PatternGeo; headway: number | null }[];
}

export function parkBoard(ix: NetIndex, parkId: string, vehicles: Vehicle[], now: number, windowS = 15 * 60): ParkBoard | null {
  const park = ix.parkById.get(parkId);
  if (!park) return null;
  const inPark = new Set(park.stops);
  const band = bandAt(kigaliSeconds(now));
  const hereMap = new Map<string, Vehicle[]>();
  const arriving: ParkBoard["arriving"] = [];
  for (const v of vehicles) {
    const g = ix.patterns.get(v.patternId);
    if (!g) continue;
    const { pos } = extrapolate(v, g, now);
    const lastK = g.pattern.stops.length - 1;
    const atEnd = v.along >= g.pattern.dists[lastK] - 10;
    if (haversine(pos, [park.lon, park.lat]) <= park.radius) {
      if (!atEnd) hereMap.set(v.patternId, [...(hereMap.get(v.patternId) ?? []), v]);
      continue;
    }
    // first stop of this pattern that lies in the park and is still ahead
    const k = g.pattern.stops.findIndex((s, i) => inPark.has(s) && g.pattern.dists[i] > v.along);
    if (k < 0) continue;
    const s = etaSeconds(v, g, k, now);
    if (s != null && s <= windowS) arriving.push({ vehicle: v, pattern: g, seconds: s });
  }
  arriving.sort((a, b) => a.seconds - b.seconds);
  const here = [...hereMap.entries()]
    .map(([pid, vs]) => ({ pattern: ix.patterns.get(pid)!, vehicles: vs }))
    .sort((a, b) => b.vehicles.length - a.vehicles.length);
  const departures = ix.patternList
    .filter((g) => inPark.has(g.pattern.stops[0]))
    .map((g) => ({ pattern: g, headway: headwayMin(g.route.headway, band) }))
    .sort((a, b) => a.pattern.pattern.ref.localeCompare(b.pattern.pattern.ref, "en", { numeric: true }));
  return { here, hereCount: here.reduce((n, h) => n + h.vehicles.length, 0), arriving, departures };
}
