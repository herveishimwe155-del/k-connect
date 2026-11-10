// Indexed, decoded view of network.json used by the app and server functions.
import { cumulative, decodePolyline, haversine, type LngLat } from "./geo.ts";
import type { BusPark, Network, PatternGeo, RouteInfo, Stop } from "./types.ts";

export interface StopServe {
  pattern: PatternGeo;
  /** position of the stop within pattern.stops */
  k: number;
}

export interface NetIndex {
  net: Network;
  routes: Map<string, RouteInfo>;
  patterns: Map<string, PatternGeo>;
  patternList: PatternGeo[];
  stopById: Map<string, number>;
  /** patterns that serve each stop index (boarding or alighting) */
  servesStop: StopServe[][];
  parkById: Map<string, BusPark>;
  /** park id for each stop index, if the stop is inside a park */
  parkOfStop: (string | null)[];
}

export function indexNetwork(net: Network): NetIndex {
  const routes = new Map(net.routes.map((r) => [r.ref, r]));
  const patternList: PatternGeo[] = net.patterns.map((p) => {
    const line = decodePolyline(p.shape);
    return { pattern: p, route: routes.get(p.ref)!, line, cum: cumulative(line) };
  });
  const patterns = new Map(patternList.map((g) => [g.pattern.id, g]));
  const servesStop: StopServe[][] = net.stops.map(() => []);
  for (const g of patternList) g.pattern.stops.forEach((s, k) => servesStop[s].push({ pattern: g, k }));
  const parkOfStop: (string | null)[] = net.stops.map(() => null);
  for (const pk of net.parks) for (const s of pk.stops) parkOfStop[s] ??= pk.id;
  return {
    net,
    routes,
    patterns,
    patternList,
    stopById: new Map(net.stops.map((s, i) => [s.id, i])),
    servesStop,
    parkById: new Map(net.parks.map((p) => [p.id, p])),
    parkOfStop,
  };
}

export const stopLngLat = (s: Stop | BusPark): LngLat => [s.lon, s.lat];

export function nearestStops(ix: NetIndex, at: LngLat, limit = 5, maxM = 1500): { stop: number; d: number }[] {
  return ix.net.stops
    .map((s, i) => ({ stop: i, d: haversine(at, [s.lon, s.lat]) }))
    .filter((x) => x.d <= maxM)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit);
}

/** Display headsign for a pattern: its destination. */
export const headsign = (g: PatternGeo) => g.pattern.to;

/** Where this particular bus is going: the stop its driver said it stops at, or the route's destination. */
export function busTo(ix: NetIndex, g: PatternGeo, v: { endK?: number | null }): string {
  const k = v.endK;
  return k != null && k > 0 && k < g.pattern.stops.length - 1 ? ix.net.stops[g.pattern.stops[k]].name : g.pattern.to;
}

/** Stops sharing a name within 150 m (e.g. the stop across the road). */
export function siblingStops(ix: NetIndex, stopIdx: number): number[] {
  const s = ix.net.stops[stopIdx];
  return ix.net.stops.flatMap((o, i) => (i !== stopIdx && o.name === s.name && haversine([s.lon, s.lat], [o.lon, o.lat]) < 150 ? [i] : []));
}
