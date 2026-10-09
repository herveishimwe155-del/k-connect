// Arrival-time estimates.
import { pointAt, type LngLat } from "./geo.ts";
import { DWELL_S, kigaliSeconds, speedMs } from "./service.ts";
import type { PatternGeo } from "./types.ts";
import { LIVE_STALE_MS, type Vehicle } from "./vehicles.ts";

const MIN_SPEED = 2; // m/s — crawling traffic
const MAX_SPEED = 14; // m/s — ~50 km/h
const MAX_EXTRAPOLATE_S = 45;

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Expected speed for the rest of a trip: mostly the typical speed, nudged by the bus's own. */
export function expectedSpeed(v: Vehicle, g: PatternGeo, now: number): number {
  const typical = speedMs(g.route, kigaliSeconds(now));
  const own = v.speed > 1 ? v.speed : null;
  return clamp(own ? 0.35 * own + 0.65 * typical : typical, MIN_SPEED, MAX_SPEED);
}

/**
 * Where a live bus probably is now, moving it forward from its last fix along the route
 * (never past the next stop, where it may be dwelling). Demo and estimated buses are computed for `now` already.
 */
export function extrapolate(v: Vehicle, g: PatternGeo, now: number): { along: number; pos: LngLat; heading: number } {
  if (v.kind !== "live" || v.status !== "moving") return { along: v.along, pos: v.pos, heading: v.heading };
  const dt = clamp((now - v.updatedAt) / 1000, 0, MAX_EXTRAPOLATE_S);
  const p = g.pattern;
  const nextStop = p.dists.find((d) => d > v.along + 10) ?? p.length;
  const along = Math.min(v.along + expectedSpeed(v, g, now) * dt, nextStop);
  const at = pointAt(g.line, g.cum, along);
  return { along, pos: at.pos, heading: at.heading };
}

/** Seconds until vehicle `v` reaches stop number `k` of its pattern, or null if it won't. */
export function etaSeconds(v: Vehicle, g: PatternGeo, k: number, now: number): number | null {
  const p = g.pattern;
  if (v.patternId !== p.id || k < 0 || k >= p.stops.length) return null;
  if (v.kind !== "live") {
    if (!v.arrivals) return null;
    const s = (v.arrivals[k] - now) / 1000;
    return s < -20 ? null : Math.max(0, s);
  }
  if (now - v.updatedAt > LIVE_STALE_MS) return null;
  const { along } = extrapolate(v, g, now);
  const target = p.dists[k];
  if (along > target + 25) return null; // already passed
  let between = 0;
  for (let i = 0; i < k; i++) if (p.dists[i] > along + 15) between++;
  return Math.max(0, (target - along) / expectedSpeed(v, g, now) + between * DWELL_S);
}

/** Index of the next stop ahead of a distance along the pattern. */
export function nextStopIndex(g: PatternGeo, along: number): number {
  const i = g.pattern.dists.findIndex((d) => d > along + 15);
  return i < 0 ? g.pattern.stops.length - 1 : i;
}

/** Whole minutes for display ("Due" below 1). */
export const etaMinutes = (s: number) => Math.floor(s / 60);
