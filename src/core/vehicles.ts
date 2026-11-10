import type { LngLat } from "./geo.ts";

export type Crowding = "many" | "some" | "full";
/** live: GPS from the bus · estimated: a bus park agent saw it leave, position from the usual speed · demo: simulated */
export type VehicleKind = "live" | "estimated" | "demo";
export type VehicleStatus = "layover" | "moving" | "atStop";

/** One bus on the map: real (driver/passenger/feed), estimated (departure recorded by a bus park agent) or simulated demo. */
export interface Vehicle {
  id: string;
  kind: VehicleKind;
  /** "conductor" is the driver's phone (the role was renamed; the stored value stayed) */
  source?: "conductor" | "passenger" | "feed" | "agent";
  patternId: string;
  ref: string;
  /** distance along the pattern shape (m) */
  along: number;
  pos: LngLat;
  heading: number;
  /** recent speed m/s (live) or planned speed (demo) */
  speed: number;
  /** epoch ms of the position fix */
  updatedAt: number;
  status: VehicleStatus;
  crowding?: Crowding | null;
  /** number of riders sharing this bus (passenger-sourced buses) */
  riders?: number;
  plate?: string | null;
  /** live: the stop (index in the pattern) where the driver said this bus stops, when it turns back
   *  before the end of the route; null/absent = the end of the route */
  endK?: number | null;
  /** demo and estimated: planned epoch-ms arrival at each stop of the pattern */
  arrivals?: number[];
  /** demo and estimated: (planned or recorded) departure from the first stop */
  departs?: number;
}

/** A live bus with no update for this long is no longer shown. */
export const LIVE_STALE_MS = 2 * 60 * 1000;
/** A live bus suppresses demo buses on its pattern for this long. */
export const LIVE_SUPPRESSES_DEMO_MS = 10 * 60 * 1000;

/** The last stop this bus will serve: where the driver said it stops, or the end of its route. */
export const lastStopK = (v: Pick<Vehicle, "endK">, stopsCount: number) => (v.endK != null && v.endK > 0 && v.endK < stopsCount - 1 ? v.endK : stopsCount - 1);
