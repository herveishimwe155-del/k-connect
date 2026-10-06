// Shape of public/data/network.json — the static bus network built from OpenStreetMap.
import type { LngLat } from "./geo.ts";

export interface Headways {
  /** minutes between buses in the morning and evening rush */
  peak: number;
  /** minutes between buses during the day */
  offpeak: number;
  /** minutes between buses early morning / late evening */
  evening: number;
}

export interface RouteInfo {
  ref: string; // "302"
  name: string; // "Kimironko ↔ CBD"
  operator: string; // "RFTC"
  zone: string; // "3"
  color: string; // "#1a9e55"
  fare: number | null; // RWF, full route
  fareSource: string | null;
  altCode: string | null; // Ecofleet code when confirmed
  headway: Headways;
  headwaySource: string;
  /** typical average speed incl. stops, km/h */
  speedKmh: number;
  patterns: string[];
}

export interface Pattern {
  id: string; // OSM relation id
  ref: string;
  from: string;
  to: string;
  via: string | null;
  /** encoded polyline (precision 5) */
  shape: string;
  length: number; // m
  /** indices into network.stops, in travel order */
  stops: number[];
  /** distance along shape (m) for each stop */
  dists: number[];
}

export interface Stop {
  id: string; // "n5448106041"
  name: string;
  lat: number;
  lon: number;
  /** name was borrowed from a nearby stop / landmark */
  approx?: boolean;
  shelter?: boolean;
}

export interface BusPark {
  id: string; // slug, e.g. "nyabugogo"
  name: string;
  lat: number;
  lon: number;
  radius: number; // m — a bus inside this circle counts as "at the park"
  stops: number[]; // stop indices that belong to the park
}

export interface Place {
  n: string; // name
  t: string; // kind: suburb, hospital, school…
  lat: number;
  lon: number;
}

export interface Network {
  version: number;
  generatedAt: string;
  osmBase: string;
  attribution: string;
  routes: RouteInfo[];
  patterns: Pattern[];
  stops: Stop[];
  parks: BusPark[];
}

/** Decoded, query-friendly view of a pattern, built once on the client. */
export interface PatternGeo {
  pattern: Pattern;
  route: RouteInfo;
  line: LngLat[];
  cum: number[];
}
