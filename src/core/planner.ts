// Trip planner A → B (RAPTOR-style rounds over the frequency-based network).
// Small network (41 routes, ~370 stops), so it runs on the phone in a few milliseconds.
// Waits use a real arriving bus when one is known (live, or demo in showcase mode); otherwise
// half the usual gap between buses — and the journey says so.
import { etaSeconds } from "./eta.ts";
import { rideFare } from "./fares.ts";
import { haversine, type LngLat } from "./geo.ts";
import type { NetIndex } from "./network.ts";
import { DWELL_S, bandAt, headwayMin, kigaliSeconds, speedMs } from "./service.ts";
import type { PatternGeo } from "./types.ts";
import { lastStopK, type Vehicle } from "./vehicles.ts";

export const WALK_MS = 1.2; // m/s
export const WALK_DETOUR = 1.3; // streets are not straight lines
const MAX_ACCESS_M = 900;
const MAX_TRANSFER_M = 400;
const MAX_ROUNDS = 3; // up to 2 changes of bus

export interface WalkLeg {
  kind: "walk";
  from: LngLat;
  to: LngLat;
  meters: number;
  seconds: number;
  toStop?: number;
}

export interface RideLeg {
  kind: "ride";
  pattern: PatternGeo;
  fromK: number;
  toK: number;
  /** when the rider reaches the boarding stop (epoch ms) */
  atStop: number;
  waitSeconds: number;
  /** the bus that will be taken, when known */
  vehicle: Vehicle | null;
  /** usual minutes between buses (when no known bus) */
  headway: number | null;
  rideSeconds: number;
}

export type Leg = WalkLeg | RideLeg;

export interface Journey {
  legs: Leg[];
  depart: number;
  arrive: number;
  rides: number;
  walkMeters: number;
  fare: number | null;
}

const walkSeconds = (m: number) => (m * WALK_DETOUR) / WALK_MS;

interface Label {
  t: number; // epoch ms arrival at this stop
  from: { kind: "access" } | { kind: "ride"; pattern: PatternGeo; fromK: number; toK: number; prevStop: number; wait: number; vehicle: Vehicle | null; headway: number | null; atStop: number } | { kind: "walk"; prevStop: number; meters: number };
}

// stop → stops within walking distance (cached per network)
const transferCache = new WeakMap<NetIndex, { to: number; m: number }[][]>();
function transfers(ix: NetIndex): { to: number; m: number }[][] {
  let t = transferCache.get(ix);
  if (t) return t;
  const s = ix.net.stops;
  t = s.map(() => []);
  for (let i = 0; i < s.length; i++)
    for (let j = i + 1; j < s.length; j++) {
      const m = haversine([s[i].lon, s[i].lat], [s[j].lon, s[j].lat]);
      if (m <= MAX_TRANSFER_M) {
        t[i].push({ to: j, m });
        t[j].push({ to: i, m });
      }
    }
  transferCache.set(ix, t);
  return t;
}

/** Seconds between stop k0 and k1 on a pattern for a bus leaving at `at`. */
function rideTime(g: PatternGeo, k0: number, k1: number, at: number): number {
  const v = speedMs(g.route, kigaliSeconds(at));
  return (g.pattern.dists[k1] - g.pattern.dists[k0]) / v + Math.max(0, k1 - k0 - 1) * DWELL_S;
}

/** Wait at stop k of pattern g for someone arriving at `t`: a known bus if any, else half the headway. */
function waitFor(g: PatternGeo, k: number, t: number, vehicles: Vehicle[], now: number): { wait: number; vehicle: Vehicle | null; headway: number | null } | null {
  let best: { wait: number; vehicle: Vehicle } | null = null;
  for (const v of vehicles) {
    if (v.patternId !== g.pattern.id) continue;
    if (k >= lastStopK(v, g.pattern.stops.length)) continue; // this bus stops before here
    const s = etaSeconds(v, g, k, now);
    if (s == null) continue;
    const arrives = now + s * 1000;
    if (arrives < t) continue;
    const w = (arrives - t) / 1000;
    if (!best || w < best.wait) best = { wait: w, vehicle: v };
  }
  const hw = headwayMin(g.route.headway, bandAt(kigaliSeconds(t)));
  if (best && (hw == null || best.wait <= hw * 60)) return { ...best, headway: hw };
  if (hw == null) return null; // no service now
  return { wait: (hw * 60) / 2, vehicle: null, headway: hw };
}

export function planTrips(ix: NetIndex, origin: LngLat, dest: LngLat, now: number, vehicles: Vehicle[] = [], limit = 3): Journey[] {
  const stops = ix.net.stops;
  const n = stops.length;
  const xfer = transfers(ix);
  const egress = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const m = haversine([stops[i].lon, stops[i].lat], dest);
    if (m <= MAX_ACCESS_M) egress.set(i, m);
  }

  // labels[round][stop]
  const labels: (Label | undefined)[][] = [];
  const best: number[] = new Array(n).fill(Infinity);
  const r0: (Label | undefined)[] = new Array(n);
  const marked = new Set<number>();
  for (let i = 0; i < n; i++) {
    const m = haversine(origin, [stops[i].lon, stops[i].lat]);
    if (m > MAX_ACCESS_M) continue;
    const t = now + walkSeconds(m) * 1000;
    r0[i] = { t, from: { kind: "access" } };
    best[i] = t;
    marked.add(i);
  }
  labels.push(r0);

  for (let round = 1; round <= MAX_ROUNDS && marked.size; round++) {
    const prev = labels[round - 1];
    const cur: (Label | undefined)[] = new Array(n);
    const improved = new Set<number>();
    // routes serving marked stops
    const queue = new Map<string, number>();
    for (const s of marked)
      for (const { pattern: g, k } of ix.servesStop[s]) {
        const q = queue.get(g.pattern.id);
        if (q == null || k < q) queue.set(g.pattern.id, k);
      }
    for (const [pid, startK] of queue) {
      const g = ix.patterns.get(pid)!;
      const p = g.pattern;
      let boardK = -1;
      let boardDep = Infinity; // departure time from boardK
      let boardInfo: { wait: number; vehicle: Vehicle | null; headway: number | null; atStop: number; prevStop: number } | null = null;
      for (let k = startK; k < p.stops.length; k++) {
        const s = p.stops[k];
        // alight here?
        // a bus that stops early (its driver said so) can't take the rider past its last stop
        if (boardK >= 0 && k > boardK && (!boardInfo?.vehicle || k <= lastStopK(boardInfo.vehicle, p.stops.length))) {
          const arr = boardDep + rideTime(g, boardK, k, boardDep) * 1000;
          if (arr < best[s] && arr < (cur[s]?.t ?? Infinity)) {
            cur[s] = {
              t: arr,
              from: { kind: "ride", pattern: g, fromK: boardK, toK: k, prevStop: boardInfo!.prevStop, wait: boardInfo!.wait, vehicle: boardInfo!.vehicle, headway: boardInfo!.headway, atStop: boardInfo!.atStop },
            };
            best[s] = arr;
            improved.add(s);
          }
        }
        // (re)board here if that leaves earlier than the current bus would pass
        const lab = prev[s];
        if (lab && k < p.stops.length - 1) {
          const w = waitFor(g, k, lab.t, vehicles, now);
          if (w) {
            const dep = lab.t + w.wait * 1000;
            const passing = boardK >= 0 ? boardDep + rideTime(g, boardK, k, boardDep) * 1000 : Infinity;
            if (dep < passing) {
              boardK = k;
              boardDep = dep;
              boardInfo = { ...w, atStop: lab.t, prevStop: s };
            }
          }
        }
      }
    }
    // walking transfers from improved stops
    for (const s of [...improved]) {
      for (const { to, m } of xfer[s]) {
        const t = cur[s]!.t + walkSeconds(m) * 1000;
        if (t < best[to] && t < (cur[to]?.t ?? Infinity)) {
          cur[to] = { t, from: { kind: "walk", prevStop: s, meters: m } };
          best[to] = t;
          improved.add(to);
        }
      }
    }
    labels.push(cur);
    marked.clear();
    for (const s of improved) marked.add(s);
  }

  // build one journey per round (fewest rides first), keep the useful ones
  const journeys: Journey[] = [];
  for (let round = 1; round < labels.length; round++) {
    let bestStop = -1;
    let bestT = Infinity;
    for (const [s, m] of egress) {
      const lab = labels[round][s];
      if (!lab || lab.from.kind !== "ride") continue;
      const t = lab.t + walkSeconds(m) * 1000;
      if (t < bestT) {
        bestT = t;
        bestStop = s;
      }
    }
    if (bestStop < 0) continue;
    const legs: Leg[] = [];
    let s = bestStop;
    let r = round;
    const em = egress.get(bestStop)!;
    legs.unshift({ kind: "walk", from: [stops[s].lon, stops[s].lat], to: dest, meters: em, seconds: walkSeconds(em) });
    let guard = 0;
    while (guard++ < 20) {
      const lab = labels[r][s];
      if (!lab) break;
      if (lab.from.kind === "access") {
        const m = haversine(origin, [stops[s].lon, stops[s].lat]);
        legs.unshift({ kind: "walk", from: origin, to: [stops[s].lon, stops[s].lat], meters: m, seconds: walkSeconds(m), toStop: s });
        break;
      }
      if (lab.from.kind === "walk") {
        const p = lab.from.prevStop;
        legs.unshift({ kind: "walk", from: [stops[p].lon, stops[p].lat], to: [stops[s].lon, stops[s].lat], meters: lab.from.meters, seconds: walkSeconds(lab.from.meters), toStop: s });
        s = p;
        continue; // walking transfers stay in the same round
      }
      const f = lab.from;
      legs.unshift({
        kind: "ride",
        pattern: f.pattern,
        fromK: f.fromK,
        toK: f.toK,
        atStop: f.atStop,
        waitSeconds: f.wait,
        vehicle: f.vehicle,
        headway: f.headway,
        rideSeconds: rideTime(f.pattern, f.fromK, f.toK, f.atStop + f.wait * 1000),
      });
      s = f.prevStop;
      r--;
    }
    const rides = legs.filter((l): l is RideLeg => l.kind === "ride");
    // distance-based fares (RURA): each bus is paid for the distance ridden on it
    journeys.push({
      legs: legs.filter((l) => l.kind === "ride" || l.meters > 20),
      depart: now,
      arrive: bestT,
      rides: rides.length,
      walkMeters: legs.reduce((a, l) => a + (l.kind === "walk" ? l.meters : 0), 0),
      fare: rides.reduce((a, l) => a + rideFare(l.pattern, l.fromK, l.toK), 0),
    });
  }

  // drop journeys with more changes that aren't meaningfully faster (≥ 5 min) than one with fewer
  const kept: Journey[] = [];
  for (const j of journeys.sort((a, b) => a.rides - b.rides)) {
    if (kept.some((k) => k.arrive <= j.arrive + 5 * 60 * 1000)) continue;
    kept.push(j);
  }
  // a short walk can beat any bus
  const walkM = haversine(origin, dest);
  if (walkM < 2000) {
    const walk: Journey = {
      legs: [{ kind: "walk", from: origin, to: dest, meters: walkM, seconds: walkSeconds(walkM) }],
      depart: now,
      arrive: now + walkSeconds(walkM) * 1000,
      rides: 0,
      walkMeters: walkM,
      fare: 0,
    };
    if (!kept.length || walk.arrive < Math.min(...kept.map((k) => k.arrive)) + 3 * 60 * 1000) kept.unshift(walk);
  }
  return kept.sort((a, b) => a.arrive - b.arrive).slice(0, limit);
}

/**
 * "Arrive by": the latest trips (from the usual timetable, no live buses) that still reach the
 * destination by `arriveBy`. Starts from a guess and moves the departure until the best trip
 * arrives just in time; returns the trips that make it, latest arrival first.
 */
export function planArriveBy(ix: NetIndex, origin: LngLat, dest: LngLat, arriveBy: number, limit = 3): Journey[] {
  let depart = arriveBy - 45 * 60 * 1000;
  let best: Journey[] = [];
  for (let i = 0; i < 6; i++) {
    const js = planTrips(ix, origin, dest, depart, [], limit);
    if (!js.length) {
      depart -= 30 * 60 * 1000; // nothing running then (night): try earlier
      continue;
    }
    const ok = js.filter((j) => j.arrive <= arriveBy);
    if (ok.length) best = ok;
    const slack = arriveBy - js[0].arrive;
    if (slack >= 0 && slack < 3 * 60 * 1000) break;
    // too late: leave earlier by the overshoot (plus a minute); too early: leave later, by most of the slack
    depart += slack < 0 ? slack - 60 * 1000 : Math.round(slack * 0.8);
  }
  return best.sort((a, b) => b.arrive - a.arrive).slice(0, limit);
}
