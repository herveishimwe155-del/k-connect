// "Service forecast" for the home screen: like an hourly weather forecast, but for buses.
// Everything here comes from the usual timetable (the same model that drives demo buses), so it
// is labelled as such wherever it is shown.
import type { NetIndex } from "@/core/network.ts";
import { bandAt, headwayMin, kigaliDay, kigaliToMs, type Band } from "@/core/service.ts";
import { computeFleet } from "./fleet.ts";

export interface HourPoint {
  hour: number;
  buses: number;
}

export const FIRST_HOUR = 5;
export const LAST_HOUR = 22;

/** Typical number of buses on the road in each hour of today (sampled at half past). */
export function serviceForecast(ix: NetIndex, now: number): HourPoint[] {
  const day = kigaliDay(now);
  const out: HourPoint[] = [];
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) out.push({ hour: h, buses: computeFleet(ix, [], "map", kigaliToMs(day, h * 3600 + 1800)).demo.length });
  return out;
}

/** Usual minutes between buses in a time band: on the busiest quarter of routes at rush hour, the median otherwise. */
export function typicalWait(ix: NetIndex, band: Band): number | null {
  const hws = ix.net.routes
    .map((r) => headwayMin(r.headway, band))
    .filter((h): h is number => h != null)
    .sort((a, b) => a - b);
  if (!hws.length) return null;
  const q = band === "amPeak" || band === "pmPeak" || band === "early" ? 0.25 : 0.5;
  return Math.round(hws[Math.min(hws.length - 1, Math.floor(hws.length * q))]);
}

/** Usual departures per hour from a set of route directions (e.g. those starting at a bus park). */
export function departuresPerHour(headways: { headway: Parameters<typeof headwayMin>[0] }[]): HourPoint[] {
  const out: HourPoint[] = [];
  for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
    const band = bandAt(h * 3600 + 1800);
    let n = 0;
    for (const r of headways) {
      const hw = headwayMin(r.headway, band);
      if (hw) n += 60 / hw;
    }
    out.push({ hour: h, buses: Math.round(n) });
  }
  return out;
}
