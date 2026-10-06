import type { LngLat } from "./geo.ts";

export type Crowding = "many" | "some" | "full";
export type VehicleKind = "live" | "demo";
export type VehicleStatus = "layover" | "moving" | "atStop";

/** One bus on the map — real (conductor/passenger/feed) or simulated demo. */
export interface Vehicle {
  id: string;
  kind: VehicleKind;
  source?: "conductor" | "passenger" | "feed";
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
  /** demo only: planned epoch-ms arrival at each stop of the pattern */
  arrivals?: number[];
  /** demo only: planned departure from the first stop */
  departs?: number;
}

/** A live bus with no update for this long is no longer shown. */
export const LIVE_STALE_MS = 2 * 60 * 1000;
/** A live bus suppresses demo buses on its pattern for this long. */
export const LIVE_SUPPRESSES_DEMO_MS = 10 * 60 * 1000;
