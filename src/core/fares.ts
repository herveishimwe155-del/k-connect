// Kigali bus fares: distance-based, set by RURA ("Igiciro mu Mujyi wa Kigali", April 2026).
// Fare = base rate (59.28 RWF/km) × a factor that falls with distance × km, published as a table
// for 1–25 km. Riders tap their card when they board and again when they get off, and pay for the
// distance between the two. Each bus is paid separately.
// Source: https://www.rura.rw/fileadmin/user_upload/RURA/Documents/Tariffs/City_of_Kigali_Public_Transport_tariff_April_2026.pdf
import type { PatternGeo } from "./types.ts";

export const FARE_SOURCE = "RURA, City of Kigali public transport tariff, April 2026 (distance-based)";
export const FARE_URL = "https://www.rura.rw/publications/tariffs";
export const BASE_RWF_PER_KM = 59.28;

/** RURA's published fare (RWF) for 1–25 km; index = km. */
const TABLE = [0, 237, 237, 267, 285, 326, 356, 415, 427, 480, 504, 554, 605, 655, 705, 756, 759, 806, 854, 901, 948, 933, 978, 1023, 1067, 1112];
/** Factor RURA applies beyond the table (the last band, 21–25 km). */
const LONG_FACTOR = 0.75;

/** Kilometres charged for a ride: to the nearest km, at least 1 (matches RURA's Nyabugogo–Kabuga example). */
export const chargedKm = (meters: number) => Math.max(1, Math.round(meters / 1000));

export function fareForKm(km: number): number {
  const k = Math.max(1, Math.round(km));
  return k < TABLE.length ? TABLE[k] : Math.round(BASE_RWF_PER_KM * LONG_FACTOR * k);
}

/** Fare for riding a pattern from stop number fromK to stop number toK. */
export function rideFare(g: PatternGeo, fromK: number, toK: number): number {
  const d = g.pattern.dists;
  return fareForKm(chargedKm(Math.abs(d[toK] - d[fromK])));
}

/** Cheapest and dearest fares on a route: the shortest ride, and the whole route end to end. */
export function routeFareRange(patterns: PatternGeo[]): { min: number; max: number } | null {
  if (!patterns.length) return null;
  const max = Math.max(...patterns.map((g) => rideFare(g, 0, g.pattern.stops.length - 1)));
  return { min: TABLE[1], max };
}
