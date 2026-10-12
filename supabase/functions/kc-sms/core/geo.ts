// Geometry helpers shared by the app, build scripts and Supabase Edge Functions.
// Coordinates are [lon, lat] (GeoJSON order) unless a name says otherwise.

export type LngLat = [number, number];

const R = 6371008.8;
const RAD = Math.PI / 180;

export function haversine(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLon = (b[0] - a[0]) * RAD;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Initial bearing a→b in degrees clockwise from north. */
export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
  const x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

// Local equirectangular projection: accurate to well under 1 m across a city.
function toXY(p: LngLat, lat0: number): [number, number] {
  return [p[0] * RAD * R * Math.cos(lat0 * RAD), p[1] * RAD * R];
}

/** Cumulative distance (m) at each vertex of a line. */
export function cumulative(line: LngLat[]): number[] {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1] + haversine(line[i - 1], line[i]));
  return out;
}

export interface Projection {
  /** distance along the line (m) */
  along: number;
  /** perpendicular distance from the point to the line (m) */
  offset: number;
  /** index of the segment start vertex */
  seg: number;
}

/** Project a point onto one segment, returning offset and fraction t∈[0,1]. */
function projectSeg(p: LngLat, a: LngLat, b: LngLat): { t: number; offset: number } {
  const lat0 = p[1];
  const [px, py] = toXY(p, lat0);
  const [ax, ay] = toXY(a, lat0);
  const [bx, by] = toXY(b, lat0);
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  const qx = ax + t * dx;
  const qy = ay + t * dy;
  return { t, offset: Math.hypot(px - qx, py - qy) };
}

/**
 * Snap a point to a line. Searches segments [from, to) and returns the closest.
 * `cum` must be cumulative(line).
 */
export function project(p: LngLat, line: LngLat[], cum: number[], from = 0, to = line.length - 1): Projection {
  let best: Projection = { along: 0, offset: Infinity, seg: 0 };
  for (let i = Math.max(0, from); i < Math.min(to, line.length - 1); i++) {
    const { t, offset } = projectSeg(p, line[i], line[i + 1]);
    if (offset < best.offset) best = { along: cum[i] + t * (cum[i + 1] - cum[i]), offset, seg: i };
  }
  return best;
}

/**
 * Snap a point to a line, preferring the first good match at or after `minAlong`
 * (keeps stop order monotonic on routes that pass the same street twice).
 */
export function projectForward(p: LngLat, line: LngLat[], cum: number[], minAlong: number, goodEnough = 35): Projection {
  let start = 0;
  while (start < cum.length - 2 && cum[start + 1] < minAlong) start++;
  let best: Projection | null = null;
  for (let i = start; i < line.length - 1; i++) {
    const { t, offset } = projectSeg(p, line[i], line[i + 1]);
    const along = cum[i] + t * (cum[i + 1] - cum[i]);
    if (along < minAlong) continue;
    if (!best || offset < best.offset) best = { along, offset, seg: i };
    else if (best.offset < goodEnough && offset > best.offset + 60) break; // left the local minimum
  }
  return best ?? project(p, line, cum);
}

/** Point (and heading) at a given distance along a line. */
export function pointAt(line: LngLat[], cum: number[], along: number): { pos: LngLat; heading: number; seg: number } {
  const total = cum[cum.length - 1];
  const d = Math.max(0, Math.min(total, along));
  // binary search for the segment
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const a = line[lo];
  const b = line[Math.min(lo + 1, line.length - 1)];
  const segLen = cum[Math.min(lo + 1, cum.length - 1)] - cum[lo];
  const t = segLen > 0 ? (d - cum[lo]) / segLen : 0;
  return {
    pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
    heading: bearing(a, b),
    seg: lo,
  };
}

/** The part of a line between two distances along it. */
export function sliceLine(line: LngLat[], cum: number[], from: number, to: number): LngLat[] {
  const out: LngLat[] = [pointAt(line, cum, from).pos];
  for (let i = 0; i < line.length; i++) if (cum[i] > from && cum[i] < to) out.push(line[i]);
  out.push(pointAt(line, cum, to).pos);
  return out;
}

/** Douglas–Peucker simplification with a tolerance in metres. */
export function simplify(line: LngLat[], tolerance: number): LngLat[] {
  if (line.length <= 2) return line.slice();
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    let maxD = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = projectSeg(line[i], line[s], line[e]).offset;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > tolerance && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

// Google encoded polyline (precision 5 ≈ 1.1 m), stored lat,lon as per the format.
export function encodePolyline(line: LngLat[], precision = 5): string {
  const f = 10 ** precision;
  let out = "";
  let pLat = 0;
  let pLon = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    while (n >= 0x20) {
      out += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
      n >>= 5;
    }
    out += String.fromCharCode(n + 63);
  };
  for (const [lon, lat] of line) {
    const la = Math.round(lat * f);
    const lo = Math.round(lon * f);
    enc(la - pLat);
    enc(lo - pLon);
    pLat = la;
    pLon = lo;
  }
  return out;
}

export function decodePolyline(str: string, precision = 5): LngLat[] {
  const f = 10 ** precision;
  const out: LngLat[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const dec = () => {
    let result = 0;
    let shift = 0;
    let b: number;
    do {
      b = str.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < str.length) {
    lat += dec();
    lon += dec();
    out.push([lon / f, lat / f]);
  }
  return out;
}

export function centroid(points: LngLat[]): LngLat {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p[0];
    y += p[1];
  }
  return [x / points.length, y / points.length];
}
