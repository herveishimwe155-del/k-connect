"use client";
// The rider's trips and places, kept on this phone: trips planned for later (saved as soon as they are
// planned), routes saved for every day, and home / work / favourite places.
import type { LngLat } from "@/core/geo.ts";
import type { Journey } from "@/core/planner.ts";
import { useApp, type MyPlace, type SavedTrip } from "./store.ts";

export const llParam = (p: { lat: number; lon: number }) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
const llOf = (x: LngLat) => `${x[1].toFixed(5)},${x[0].toFixed(5)}`;

/** The /go link that opens a plan (from "my location" when `from` is null). */
export function planHref(p: {
  fromName?: string;
  from?: LngLat | null;
  toName: string;
  to: LngLat;
  at?: number | null;
  mode?: "leave" | "arrive";
}): string {
  const q = new URLSearchParams({ to: llOf(p.to), toName: p.toName });
  if (p.from) {
    q.set("from", llOf(p.from));
    q.set("fromName", p.fromName ?? "");
  }
  if (p.at) q.set("at", String(p.at));
  if (p.at && p.mode === "arrive") q.set("by", "1");
  return `/go?${q.toString()}`;
}

const sameRoute = (a: Pick<SavedTrip, "from" | "to">, b: Pick<SavedTrip, "from" | "to">) =>
  a.to[0].toFixed(4) === b.to[0].toFixed(4) &&
  a.to[1].toFixed(4) === b.to[1].toFixed(4) &&
  (a.from == null) === (b.from == null) &&
  (a.from == null || (a.from[0].toFixed(4) === b.from![0].toFixed(4) && a.from[1].toFixed(4) === b.from![1].toFixed(4)));

/** Save (or update) a trip. A planned trip replaces one for the same route and time; a route replaces the same route. */
export function saveTrip(t: Omit<SavedTrip, "id" | "savedAt">, j?: Journey | null): SavedTrip {
  const st = useApp.getState();
  const rides = j?.legs.filter((l) => l.kind === "ride") ?? [];
  const trip: SavedTrip = {
    ...t,
    refs: j ? rides.map((r) => (r.kind === "ride" ? r.pattern.pattern.ref : "")) : t.refs,
    leaveBy: j ? j.depart : t.leaveBy,
    arrive: j ? j.arrive : t.arrive,
    fare: j ? j.fare : t.fare,
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    savedAt: Date.now(),
  };
  const others = st.trips.filter(
    (x) => !(sameRoute(x, trip) && (x.at == null) === (trip.at == null) && (trip.at == null || Math.abs((x.at ?? 0) - trip.at) < 60000)),
  );
  st.set({ trips: [trip, ...others].slice(0, 40) });
  return trip;
}

export const removeTrip = (id: string) => useApp.getState().set({ trips: useApp.getState().trips.filter((x) => x.id !== id) });

export function isSavedRoute(from: LngLat | null, to: LngLat): boolean {
  return useApp.getState().trips.some((x) => x.at == null && sameRoute(x, { from, to }));
}

/** Set home or work (replacing the old one), or add a favourite. */
export function savePlace(kind: MyPlace["kind"], p: { name: string; lat: number; lon: number }) {
  const st = useApp.getState();
  const keep = st.myPlaces.filter((x) => (kind === "fav" ? x.name !== p.name : x.kind !== kind));
  st.set({ myPlaces: [...keep, { id: `${kind}-${Date.now().toString(36)}`, kind, name: p.name, lat: p.lat, lon: p.lon }] });
}
export const removePlace = (id: string) => useApp.getState().set({ myPlaces: useApp.getState().myPlaces.filter((x) => x.id !== id) });

/** "2 h 10 min", "25 min" — how long until a time. */
export function fmtIn(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${String(m % 60).padStart(2, "0")}`;
  return `${Math.round(h / 24)} d`;
}
