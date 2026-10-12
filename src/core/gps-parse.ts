// Reads one position sent by a GPS tracker, in the formats trackers and tracking apps commonly use.
// Used by the website's /api/gps route (trackers in buses → LIVE buses).
//
//   OsmAnd / Traccar protocol   ?id=ID&lat=-1.95&lon=30.1&timestamp=UNIX&speed=KNOTS&bearing=DEG&accuracy=M
//   Traccar Client app (JSON)   {"device_id", "location": {"timestamp", "coords": {"latitude", "longitude", "speed" (m/s), "heading", "accuracy"}}}
//   Traccar forwarding (JSON)   {"device": {"uniqueId"}, "position": {"latitude", "longitude", "speed" (knots), "course", "accuracy", "fixTime"}}
//   Plain JSON                  {"id", "lat", "lon", "speed" (m/s), "heading", "time" (ISO or unix)}

export interface GpsFix {
  id: string | null;
  lat: number;
  lon: number;
  /** m/s */
  speed: number | null;
  heading: number | null;
  accuracy: number | null;
  time: Date | null;
}

const KNOT = 0.514444;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const when = (v: unknown): Date | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  // unix seconds or milliseconds, or an ISO date
  const d = Number.isFinite(n) ? new Date(n < 1e12 ? n * 1000 : n) : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};
const str = (v: unknown): string | null => (v === null || v === undefined || v === "" ? null : String(v).slice(0, 64));

export function parseGps(q: URLSearchParams, body: Record<string, unknown> | null): GpsFix | null {
  const b = body ?? {};
  const pos = (b.position ?? null) as Record<string, unknown> | null; // Traccar forwarding
  const loc = (b.location ?? null) as Record<string, unknown> | null; // Traccar Client app
  const coords = (loc?.coords ?? null) as Record<string, unknown> | null;
  const device = (b.device ?? null) as Record<string, unknown> | null;
  if (pos) {
    const lat = num(pos.latitude);
    const lon = num(pos.longitude);
    if (lat == null || lon == null) return null;
    const kn = num(pos.speed);
    return { id: str(device?.uniqueId), lat, lon, speed: kn == null ? null : kn * KNOT, heading: num(pos.course), accuracy: num(pos.accuracy), time: when(pos.fixTime ?? pos.deviceTime) };
  }
  if (coords) {
    const lat = num(coords.latitude);
    const lon = num(coords.longitude);
    if (lat == null || lon == null) return null;
    const sp = num(coords.speed);
    return { id: str(b.device_id ?? q.get("id")), lat, lon, speed: sp != null && sp >= 0 ? sp : null, heading: num(coords.heading), accuracy: num(coords.accuracy), time: when(loc?.timestamp) };
  }
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const v = b[k] ?? q.get(k);
      if (v !== null && v !== undefined && v !== "") return v;
    }
    return null;
  };
  const lat = num(get("lat", "latitude"));
  const lon = num(get("lon", "lng", "longitude"));
  if (lat == null || lon == null) return null;
  // OsmAnd/Traccar protocol speeds are knots; plain JSON speeds are m/s
  const fromJson = body != null && (b.lat != null || b.latitude != null);
  const sp = num(get("speed"));
  return {
    id: str(get("id", "deviceid", "device_id", "uniqueId")),
    lat,
    lon,
    speed: sp == null ? null : fromJson ? sp : sp * KNOT,
    heading: num(get("bearing", "heading", "course")),
    accuracy: num(get("accuracy", "hdop")),
    time: when(get("timestamp", "time", "fixTime")),
  };
}
