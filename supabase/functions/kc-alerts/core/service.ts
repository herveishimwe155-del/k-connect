// Service model: operating hours, time bands, headways and speeds.
// Based on Kigali schedules (05:00–23:00, rush 06:30–09:00 and 16:30–20:00) and the
// 2019 World Bank / GoMetro survey of measured bus trips (median ~16 km/h incl. stops).
import type { Headways, RouteInfo } from "./types.ts";

/** Kigali is UTC+2 all year (no daylight saving). */
export const KIGALI_OFFSET_S = 2 * 3600;
export const SERVICE_START_S = 5 * 3600; // 05:00
export const SERVICE_END_S = 23 * 3600; // last departures 23:00
export const DWELL_S = 20; // average stop time per intermediate stop
export const DAY_S = 86400;

export type Band = "early" | "amPeak" | "midday" | "pmPeak" | "late" | "closed";

export const BANDS: { band: Band; start: number; end: number }[] = [
  { band: "early", start: 5 * 3600, end: 6.5 * 3600 },
  { band: "amPeak", start: 6.5 * 3600, end: 9 * 3600 },
  { band: "midday", start: 9 * 3600, end: 16.5 * 3600 },
  { band: "pmPeak", start: 16.5 * 3600, end: 20 * 3600 },
  { band: "late", start: 20 * 3600, end: 23 * 3600 },
];

/** Speed multiplier relative to the route's measured (rush-hour) speed. */
const SPEED_FACTOR: Record<Band, number> = {
  early: 1.25,
  amPeak: 1.0,
  midday: 1.08,
  pmPeak: 0.92,
  late: 1.2,
  closed: 1.25,
};

/** Seconds since local (Kigali) midnight. */
export function kigaliSeconds(ms: number): number {
  return (((ms / 1000 + KIGALI_OFFSET_S) % DAY_S) + DAY_S) % DAY_S;
}

/** Local day number (days since epoch in Kigali time). */
export function kigaliDay(ms: number): number {
  return Math.floor((ms / 1000 + KIGALI_OFFSET_S) / DAY_S);
}

/** Epoch ms for local seconds-of-day on a given local day. */
export function kigaliToMs(day: number, secOfDay: number): number {
  return (day * DAY_S + secOfDay - KIGALI_OFFSET_S) * 1000;
}

export function bandAt(secOfDay: number): Band {
  for (const b of BANDS) if (secOfDay >= b.start && secOfDay < b.end) return b.band;
  return "closed";
}

export function headwayMin(h: Headways, band: Band): number | null {
  switch (band) {
    case "amPeak":
    case "pmPeak":
      return h.peak;
    case "midday":
      return h.offpeak;
    case "early":
    case "late":
      return h.evening;
    default:
      return null;
  }
}

/** Typical speed in m/s for a route at a time of day. */
export function speedMs(route: RouteInfo, secOfDay: number): number {
  return (route.speedKmh * SPEED_FACTOR[bandAt(secOfDay)]) / 3.6;
}

/** Derive headways from a measured rush-hour headway (minutes). */
export function headwaysFromPeak(peak: number): Headways {
  const p = Math.max(5, Math.min(40, Math.round(peak)));
  return { peak: p, offpeak: Math.min(45, Math.round(p * 1.25)), evening: Math.min(60, Math.round(p * 2)) };
}

/** "HH:MM" from seconds of day. */
export function hhmm(secOfDay: number): string {
  const s = ((Math.round(secOfDay) % DAY_S) + DAY_S) % DAY_S;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
