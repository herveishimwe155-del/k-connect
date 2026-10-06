// Builds the K-connect bus network from the raw OpenStreetMap + GoMetro data.
// Run: node scripts/build-network.ts
// Outputs: public/data/network.json, public/data/places.json, public/gtfs/k-connect-gtfs.zip
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import {
  centroid,
  cumulative,
  decodePolyline,
  encodePolyline,
  haversine,
  projectForward,
  simplify,
  sliceLine,
  type LngLat,
} from "../src/core/geo.ts";
import { BANDS, DWELL_S, headwayMin, headwaysFromPeak, hhmm } from "../src/core/service.ts";
import type { BusPark, Network, Pattern, Place, RouteInfo, Stop } from "../src/core/types.ts";

const ROOT = join(import.meta.dirname, "..");
const RAW = join(ROOT, "data", "raw");
const readJson = (f: string) => JSON.parse(readFileSync(join(RAW, f), "utf8"));

type OsmGeom = { lat: number; lon: number };
type OsmMember = { type: "node" | "way" | "relation"; ref: number; role: string; lat?: number; lon?: number; geometry?: OsmGeom[] };
type OsmEl = {
  type: "node" | "way" | "relation";
  id: number;
  tags?: Record<string, string>;
  lat?: number;
  lon?: number;
  center?: OsmGeom;
  geometry?: OsmGeom[];
  members?: OsmMember[];
};

const routesRaw: { elements: OsmEl[]; osm3s: { timestamp_osm_base: string } } = readJson("osm-routes.json");
const membersRaw: { elements: OsmEl[] } = readJson("osm-members.json");
const stationsRaw: { elements: OsmEl[] } = readJson("osm-stations.json");
const placesRaw: { elements: OsmEl[] } = readJson("osm-places.json");

const warnings: string[] = [];
const warn = (s: string) => warnings.push(s);

// ---------- tags lookup for member nodes/ways ----------
const tagsOf = new Map<string, Record<string, string>>();
for (const e of [...membersRaw.elements, ...stationsRaw.elements]) tagsOf.set(e.type[0] + e.id, e.tags ?? {});

const ll = (g: OsmGeom): LngLat => [g.lon, g.lat];
const same = (a: LngLat, b: LngLat) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;

// ---------- GoMetro survey: measured headways and speeds per route ----------
function parseCsv(file: string): Record<string, string>[] {
  const lines = readFileSync(join(RAW, "gometro", file), "utf8").replace(/\r/g, "").split("\n").filter(Boolean);
  // routes.txt has a quoted field spanning two lines; join such lines first
  const joined: string[] = [];
  for (const l of lines) {
    const prev = joined[joined.length - 1];
    if (prev !== undefined && (prev.match(/"/g)?.length ?? 0) % 2 === 1) joined[joined.length - 1] = prev + " " + l;
    else joined.push(l);
  }
  const head = joined[0].split(",");
  return joined.slice(1).map((l) => {
    const vals = l.match(/("([^"]|"")*"|[^,]*)(,|$)/g)!.map((x) => x.replace(/,$/, "").replace(/^"|"$/g, ""));
    return Object.fromEntries(head.map((k, i) => [k, vals[i] ?? ""]));
  });
}
const t2s = (t: string) => t.split(":").map(Number).reduce((acc, v, i) => acc + v * [3600, 60, 1][i], 0);
const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};

const gm = (() => {
  const trips = parseCsv("trips.txt");
  const stopTimes = parseCsv("stop_times.txt");
  const freqs = parseCsv("frequencies.txt");
  const shapes = parseCsv("shapes.txt");
  const shapePts = new Map<string, { p: LngLat; s: number }[]>();
  for (const r of shapes) {
    const arr = shapePts.get(r.shape_id) ?? [];
    arr.push({ p: [+r.shape_pt_lon, +r.shape_pt_lat], s: +r.shape_pt_sequence });
    shapePts.set(r.shape_id, arr);
  }
  const byTrip = new Map<string, Record<string, string>[]>();
  for (const s of stopTimes) byTrip.set(s.trip_id, [...(byTrip.get(s.trip_id) ?? []), s]);
  const freqOf = new Map(freqs.map((f) => [f.trip_id, +f.headway_secs / 60]));
  const speeds = new Map<string, number[]>();
  const heads = new Map<string, number[]>();
  for (const t of trips) {
    const st = (byTrip.get(t.trip_id) ?? []).sort((a, b) => +a.stop_sequence - +b.stop_sequence);
    const pts = (shapePts.get(t.shape_id) ?? []).sort((a, b) => a.s - b.s).map((x) => x.p);
    if (st.length < 2 || pts.length < 2) continue;
    const dur = t2s(st[st.length - 1].arrival_time) - t2s(st[0].departure_time);
    const km = cumulative(pts).at(-1)! / 1000;
    const kmh = km / (dur / 3600);
    const ref = t.route_id;
    if (kmh > 6 && kmh < 45) speeds.set(ref, [...(speeds.get(ref) ?? []), kmh]);
    const h = freqOf.get(t.trip_id);
    if (h) heads.set(ref, [...(heads.get(ref) ?? []), h]);
  }
  return { speeds, heads };
})();

// ---------- stops ----------
const stops: Stop[] = [];
const stopIndex = new Map<string, number>();

function stopPos(m: OsmMember): LngLat | null {
  if (m.type === "node" && m.lat != null && m.lon != null) return [m.lon, m.lat];
  if (m.type === "way" && m.geometry?.length) return centroid(m.geometry.map(ll));
  return null;
}

function addStop(m: OsmMember): number | null {
  const id = m.type[0] + m.ref;
  const existing = stopIndex.get(id);
  if (existing != null) return existing;
  const pos = stopPos(m);
  if (!pos) return null;
  const t = tagsOf.get(id) ?? {};
  const name = (t.name ?? t["name:en"] ?? t["name:fr"] ?? t["name:rw"] ?? "").trim();
  const stop: Stop = { id, name, lat: +pos[1].toFixed(6), lon: +pos[0].toFixed(6) };
  if (t.shelter === "yes") stop.shelter = true;
  stops.push(stop);
  stopIndex.set(id, stops.length - 1);
  return stops.length - 1;
}

// ---------- assemble route geometry from ordered member ways ----------
// Returns the raw line plus the vertex indices where a jump (missing way) happened.
function assemble(ways: { geom: LngLat[]; role: string }[]): { line: LngLat[]; gapAt: number[] } {
  const segs = ways.map((w) => (w.role === "backward" ? [...w.geom].reverse() : w.geom));
  const line: LngLat[] = [];
  const gapAt: number[] = [];
  const touches = (p: LngLat, g: LngLat[]) => g.some((q) => same(p, q));
  for (let i = 0; i < segs.length; i++) {
    let g = segs[i];
    const next = segs[i + 1];
    const closed = g.length > 3 && same(g[0], g[g.length - 1]);
    if (i === 0) {
      if (next) {
        const endOk = touches(g[g.length - 1], next);
        const startOk = touches(g[0], next);
        if (!endOk && startOk) g = [...g].reverse();
      }
      line.push(...g);
      continue;
    }
    const cur = line[line.length - 1];
    if (closed) {
      // roundabout: travel round the ring in its drawn direction from entry to exit
      const ring = g.slice(0, -1);
      let entry = ring.findIndex((q) => same(q, cur));
      if (entry < 0) {
        entry = 0;
        let best = Infinity;
        ring.forEach((q, k) => {
          const d = haversine(q, cur);
          if (d < best) {
            best = d;
            entry = k;
          }
        });
      }
      let exit = entry;
      if (next) {
        for (let s = 1; s <= ring.length; s++) {
          const k = (entry + s) % ring.length;
          if (same(ring[k], next[0]) || same(ring[k], next[next.length - 1])) {
            exit = k;
            break;
          }
        }
      }
      for (let s = 1; s <= ring.length; s++) {
        const k = (entry + s) % ring.length;
        line.push(ring[k]);
        if (k === exit) break;
      }
      continue;
    }
    if (same(cur, g[0])) line.push(...g.slice(1));
    else if (same(cur, g[g.length - 1])) line.push(...[...g].reverse().slice(1));
    else {
      const d0 = haversine(cur, g[0]);
      const d1 = haversine(cur, g[g.length - 1]);
      if (d1 < d0) g = [...g].reverse();
      if (Math.min(d0, d1) > 25) gapAt.push(line.length);
      line.push(...g);
    }
  }
  return { line, gapAt };
}

// ---------- road-following path through stops (OSRM), cached on disk ----------
const OSRM_DIR = join(RAW, "osrm");
mkdirSync(OSRM_DIR, { recursive: true });
async function osrmPath(key: string, pts: { pos: LngLat; curb: boolean }[]): Promise<LngLat[] | null> {
  const file = join(OSRM_DIR, `${key}.json`);
  let json: { code: string; routes: { geometry: string }[] } | null = null;
  try {
    json = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    const coords = pts.map((p) => `${p.pos[0].toFixed(6)},${p.pos[1].toFixed(6)}`).join(";");
    const approaches = pts.map((p) => (p.curb ? "curb" : "unrestricted")).join(";");
    const url = `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=polyline6&continue_straight=true&approaches=${approaches}`;
    for (let attempt = 0; attempt < 3 && !json; attempt++) {
      try {
        await new Promise((r) => setTimeout(r, 1100)); // demo server: max ~1 request/s
        const res = await fetch(url, { headers: { "User-Agent": "K-connect/0.1 (data build)" } });
        const j = await res.json();
        if (j.code === "Ok") {
          json = j;
          writeFileSync(file, JSON.stringify(j));
        } else warn(`OSRM ${key}: ${j.code} ${j.message ?? ""}`);
      } catch (err) {
        warn(`OSRM ${key}: ${String(err).slice(0, 120)}`);
      }
    }
  }
  return json ? decodePolyline(json.routes[0].geometry, 6) : null;
}

/** Drop stops that make an impossible detour (wrongly tagged members). */
function dropOutliers(idx: number[], relId: number, ref: string): number[] {
  const out = [...idx];
  for (let i = 1; i < out.length - 1; i++) {
    const a = stops[out[i - 1]];
    const b = stops[out[i]];
    const c = stops[out[i + 1]];
    const ab = haversine([a.lon, a.lat], [b.lon, b.lat]);
    const bc = haversine([b.lon, b.lat], [c.lon, c.lat]);
    const ac = haversine([a.lon, a.lat], [c.lon, c.lat]);
    if (ab + bc > 2.5 * ac + 1500) {
      warn(`relation ${relId} (${ref}): dropped stop ${b.id} "${b.name}" (detour of ${Math.round(ab + bc - ac)} m)`);
      out.splice(i, 1);
      i--;
    }
  }
  // a first/last stop far beyond the rest of the route (stray member)
  const legLen = (i: number) => haversine([stops[out[i]].lon, stops[out[i]].lat], [stops[out[i + 1]].lon, stops[out[i + 1]].lat]);
  const med = () => median(out.slice(0, -1).map((_, i) => legLen(i)));
  if (out.length > 3 && legLen(out.length - 2) > Math.max(4000, 5 * med())) {
    warn(`relation ${relId} (${ref}): dropped last stop ${stops[out[out.length - 1]].id} "${stops[out[out.length - 1]].name}"`);
    out.pop();
  }
  if (out.length > 3 && legLen(0) > Math.max(4000, 5 * med())) {
    warn(`relation ${relId} (${ref}): dropped first stop ${stops[out[0]].id} "${stops[out[0]].name}"`);
    out.shift();
  }
  return out;
}

// ---------- patterns ----------
const fixPlace = (s: string) => s.replace(/^CDB$/, "CBD").trim();
function parseName(tags: Record<string, string>) {
  const ref = tags.ref;
  const body = (tags.name ?? "").replace(new RegExp(`^${ref}\\s*`), "");
  let parts = body.split(/\s*→\s*/).filter(Boolean);
  if (parts.length < 2) parts = body.split(/\s*-\s*/).filter(Boolean);
  let from = fixPlace(parts[0] ?? tags.from ?? "");
  let to = fixPlace(parts[parts.length - 1] ?? tags.to ?? "");
  const via = parts.length > 2 ? parts.slice(1, -1).join(", ") : (tags.via ?? null);
  if (!from) from = fixPlace(tags.from ?? "");
  if (!to || to === from) to = fixPlace(tags.to && tags.to !== from ? tags.to : to);
  return { from, to, via };
}

const patterns: Pattern[] = [];
const patternLines = new Map<string, LngLat[]>();
const tariffs = new Map<string, number[]>();
const routeMeta = new Map<string, { operator: string; zone: string }>();

for (const rel of routesRaw.elements) {
  const tags = rel.tags ?? {};
  if (!tags.ref) {
    warn(`relation ${rel.id}: no ref, skipped`);
    continue;
  }
  const members = rel.members ?? [];
  const wayMembers = members.filter((m) => m.type === "way" && !/platform|plaform|stop/.test(m.role) && m.geometry?.length);
  const { line: osmLine, gapAt } = assemble(wayMembers.map((m) => ({ geom: m.geometry!.map(ll), role: m.role })));
  const osmCum = cumulative(osmLine);
  const gapRanges = gapAt.map((i) => [osmCum[i - 1], osmCum[i]] as const);

  // ordered stops (platforms preferred; stop positions only when no platform nearby)
  const stopMembers = members.filter((m) => /^(platform|plaform|stop)/.test(m.role));
  const platforms = stopMembers.filter((m) => !/^stop/.test(m.role));
  const chosen = stopMembers.filter((m) => {
    if (!/^stop/.test(m.role)) return true;
    const p = stopPos(m);
    return p && !platforms.some((q) => {
      const qp = stopPos(q);
      return qp && haversine(p, qp) < 40;
    });
  });
  let sIdx: number[] = [];
  for (const m of chosen) {
    const idx = addStop(m);
    if (idx == null || (sIdx.length && sIdx[sIdx.length - 1] === idx)) continue;
    sIdx.push(idx);
  }
  sIdx = dropOutliers(sIdx, rel.id, tags.ref);
  if (sIdx.length < 2) {
    warn(`relation ${rel.id} (${tags.ref}): fewer than 2 stops, skipped`);
    continue;
  }
  const pos = (i: number): LngLat => [stops[i].lon, stops[i].lat];
  const isArea = (i: number) => stops[i].id.startsWith("w");

  // Per leg (stop k → k+1): use the OSM line when it is clean, otherwise a routed path.
  const legs: (LngLat[] | null)[] = [];
  let along = 0;
  let prevOk = true;
  for (let k = 0; k < sIdx.length - 1; k++) {
    const a = pos(sIdx[k]);
    const b = pos(sIdx[k + 1]);
    const pa = projectForward(a, osmLine, osmCum, prevOk ? along : 0);
    const pb = projectForward(b, osmLine, osmCum, pa.along);
    const straight = haversine(a, b);
    const len = pb.along - pa.along;
    const okA = pa.offset < (isArea(sIdx[k]) ? 450 : 60);
    const okB = pb.offset < (isArea(sIdx[k + 1]) ? 450 : 60);
    const noGap = !gapRanges.some(([g0, g1]) => g1 > pa.along && g0 < pb.along);
    const sane = len >= straight * 0.8 - 50 && len <= straight * 2.2 + 400;
    if (osmLine.length > 1 && okA && okB && noGap && sane) {
      legs.push(sliceLine(osmLine, osmCum, pa.along, pb.along));
      along = pb.along;
      prevOk = true;
    } else {
      legs.push(null);
      prevOk = false;
    }
  }
  const broken = legs.filter((l) => !l).length;
  if (broken) {
    // route through all stops once, then cut the result into legs at the stops
    const routed = await osrmPath(String(rel.id), sIdx.map((i) => ({ pos: pos(i), curb: !isArea(i) })));
    if (routed) {
      const rCum = cumulative(routed);
      let at = 0;
      const cuts = sIdx.map((i) => {
        const pr = projectForward(pos(i), routed, rCum, at);
        at = pr.along;
        return pr.along;
      });
      for (let k = 0; k < legs.length; k++) {
        if (legs[k]) continue;
        let leg = sliceLine(routed, rCum, cuts[k], cuts[k + 1]);
        const straight = haversine(pos(sIdx[k]), pos(sIdx[k + 1]));
        if (cuts[k + 1] - cuts[k] > straight * 2.5 + 500) {
          // the curb-side rule forced a loop; route this leg alone without it
          const alone = await osrmPath(`${rel.id}_leg${k}`, [
            { pos: pos(sIdx[k]), curb: false },
            { pos: pos(sIdx[k + 1]), curb: false },
          ]);
          if (alone && cumulative(alone).at(-1)! < cuts[k + 1] - cuts[k]) leg = alone;
        }
        legs[k] = leg;
      }
    }
    for (let k = 0; k < legs.length; k++) if (!legs[k]) legs[k] = [pos(sIdx[k]), pos(sIdx[k + 1])]; // last resort: straight
    warn(`relation ${rel.id} (${tags.ref}): ${broken}/${legs.length} legs repaired with routing${routed ? "" : " FAILED (straight lines)"}`);
  }
  // any leg that still loops (stop drawn on the far side of a dual road): route it side-agnostic
  for (let k = 0; k < legs.length; k++) {
    const straight = haversine(pos(sIdx[k]), pos(sIdx[k + 1]));
    const legLen = cumulative(legs[k]!).at(-1)!;
    if (legLen > straight * 2.5 + 500) {
      const alone = await osrmPath(`${rel.id}_leg${k}`, [
        { pos: pos(sIdx[k]), curb: false },
        { pos: pos(sIdx[k + 1]), curb: false },
      ]);
      if (alone && cumulative(alone).at(-1)! < legLen) legs[k] = alone;
      else {
        // still loops: most likely a mis-placed stop; a straight hop is far closer to reality than a phantom detour
        warn(`relation ${rel.id} (${tags.ref}): leg ${k} looped (${Math.round(legLen)} m), using a straight hop of ${Math.round(straight)} m`);
        legs[k] = [pos(sIdx[k]), pos(sIdx[k + 1])];
      }
    }
  }
  const joined: LngLat[] = [];
  for (const leg of legs) for (const p of leg!) if (!joined.length || !same(joined[joined.length - 1], p)) joined.push(p);
  const line = simplify(joined, 2);
  const cum = cumulative(line);
  const dists: number[] = [];
  let minAlong = 0;
  for (const i of sIdx) {
    const pr = projectForward(pos(i), line, cum, minAlong);
    if (pr.offset > (isArea(i) ? 450 : 80)) warn(`relation ${rel.id} (${tags.ref}): stop ${stops[i].id} "${stops[i].name}" is ${Math.round(pr.offset)} m from the route`);
    dists.push(Math.round(pr.along));
    minAlong = pr.along;
  }
  const { from, to, via } = parseName(tags);
  patterns.push({
    id: String(rel.id),
    ref: tags.ref,
    from,
    to,
    via,
    shape: encodePolyline(line),
    length: Math.round(cum[cum.length - 1]),
    stops: sIdx,
    dists,
  });
  patternLines.set(String(rel.id), line);
  if (tags.tariff && /^\d+$/.test(tags.tariff)) tariffs.set(tags.ref, [...(tariffs.get(tags.ref) ?? []), +tags.tariff]);
  routeMeta.set(tags.ref, { operator: tags.operator ?? "", zone: tags.network_zone || routeMeta.get(tags.ref)?.zone || "" });
}

// ---------- keep only stops used by a pattern, re-index ----------
{
  const used = [...new Set(patterns.flatMap((p) => p.stops))].sort((a, b) => a - b);
  const remap = new Map(used.map((old, i) => [old, i]));
  const kept = used.map((i) => stops[i]);
  stops.length = 0;
  stops.push(...kept);
  for (const p of patterns) p.stops = p.stops.map((i) => remap.get(i)!);
}

// ---------- name the unnamed stops ----------
const places: Place[] = [];
for (const e of placesRaw.elements) {
  const t = e.tags ?? {};
  const pos = e.type === "node" ? (e.lat != null ? { lat: e.lat, lon: e.lon! } : null) : e.center;
  if (!t.name || !pos) continue;
  const kind = t.place ?? t.amenity ?? t.shop ?? t.tourism ?? t.leisure ?? t.aeroway ?? t.office ?? "place";
  const dup = places.find((p) => p.n === t.name && haversine([p.lon, p.lat], [pos.lon, pos.lat]) < 400);
  if (dup) continue;
  places.push({ n: t.name.trim(), t: kind, lat: +pos.lat.toFixed(5), lon: +pos.lon.toFixed(5) });
}

for (const s of stops) {
  if (s.name) continue;
  const p: LngLat = [s.lon, s.lat];
  let best: { name: string; d: number } | null = null;
  for (const o of stops) {
    if (!o.name || o.approx) continue;
    const d = haversine(p, [o.lon, o.lat]);
    if (d < 150 && (!best || d < best.d)) best = { name: o.name, d };
  }
  if (best) {
    s.name = best.name;
    continue;
  }
  for (const pl of places) {
    const d = haversine(p, [pl.lon, pl.lat]);
    if (d < 600 && (!best || d < best.d)) best = { name: pl.n, d };
  }
  s.name = best ? best.name : "Bus stop";
  s.approx = true;
}

// ---------- routes ----------
const ZONE_COLORS: Record<string, string> = { "1": "#0e7490", "2": "#ea580c", "3": "#15803d", "4": "#1d4ed8" };
const OPERATOR_ZONE: Record<string, string> = { KBS: "1", "Royal Express": "2" };
// Fares missing from OSM, from kigalibusservices.rw/routes (checked 2026-10-06)
const KBS_FARES: Record<string, number> = { "113": 165, "114": 163 };

const refs = [...new Set(patterns.map((p) => p.ref))].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
const routes: RouteInfo[] = refs.map((ref) => {
  const pats = patterns.filter((p) => p.ref === ref);
  const meta = routeMeta.get(ref)!;
  const zone = meta.zone || OPERATOR_ZONE[meta.operator] || ref[0];
  const a = pats[0];
  const name = a.via ? `${a.from} ↔ ${a.to}` : `${a.from} ↔ ${a.to}`;
  const t = tariffs.get(ref);
  const fare = t?.length ? Math.max(...t) : (KBS_FARES[ref] ?? null);
  const fareSource = t?.length ? "OpenStreetMap (tariff), matches KBS published fares" : KBS_FARES[ref] ? "kigalibusservices.rw" : null;
  const gmHead = gm.heads.get(ref);
  const gmSpeed = gm.speeds.get(ref);
  const headway = headwaysFromPeak(gmHead?.length ? median(gmHead) : 15);
  const speedKmh = +Math.max(12, Math.min(24, gmSpeed?.length ? median(gmSpeed) : 16)).toFixed(1);
  if (!gmHead?.length) warn(`route ${ref}: no survey headway, using default 15 min`);
  return {
    ref,
    name,
    operator: meta.operator,
    zone,
    color: ZONE_COLORS[zone] ?? "#475569",
    fare,
    fareSource,
    altCode: null,
    headway,
    headwaySource: gmHead?.length ? "2019 GoMetro/World Bank survey" : "default estimate",
    speedKmh,
    patterns: pats.map((p) => p.id),
  };
});

// ---------- bus parks ----------
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

interface Terminal {
  pos: LngLat;
  name: string;
}
const terminals: Terminal[] = [];
for (const p of patterns) {
  const first = stops[p.stops[0]];
  const last = stops[p.stops[p.stops.length - 1]];
  terminals.push({ pos: [first.lon, first.lat], name: p.from }, { pos: [last.lon, last.lat], name: p.to });
}

const parkNameFix: Record<string, string> = { CBD: "Downtown (CBD)" };
const parks: BusPark[] = [];
const stationEls = stationsRaw.elements.filter((e) => (e.tags?.name ?? "") !== "" || e.type === "way");
for (const e of stationEls) {
  const geom = e.geometry?.map(ll);
  const pos: LngLat = e.type === "node" ? [e.lon!, e.lat!] : centroid(geom!.slice(0, -1).length ? geom!.slice(0, -1) : geom!);
  const near = terminals.filter((t) => haversine(t.pos, pos) < 300);
  if (!near.length) continue;
  // name after the most common terminal name (what commuters call it)
  const counts = new Map<string, number>();
  for (const t of near) counts.set(t.name, (counts.get(t.name) ?? 0) + 1);
  const termName = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const name = parkNameFix[termName] ?? termName;
  const radius = geom ? Math.max(120, Math.max(...geom.map((g) => haversine(g, pos))) + 40) : 150;
  const existing = parks.find((pk) => haversine([pk.lon, pk.lat], pos) < 250 || pk.name === name);
  if (existing) {
    existing.radius = Math.max(existing.radius, radius);
    continue;
  }
  parks.push({ id: slug(name), name, lat: +pos[1].toFixed(6), lon: +pos[0].toFixed(6), radius: Math.round(radius), stops: [] });
}
// route terminals with no mapped bus station become small parks
for (const t of terminals) {
  if (parks.some((pk) => haversine([pk.lon, pk.lat], t.pos) < 350)) continue;
  const name = parkNameFix[t.name] ?? t.name;
  if (parks.some((pk) => pk.id === slug(name))) {
    warn(`terminal "${name}" has two far-apart ends; kept the first`);
    continue;
  }
  parks.push({ id: slug(name), name, lat: +t.pos[1].toFixed(6), lon: +t.pos[0].toFixed(6), radius: 150, stops: [] });
}
for (const pk of parks) {
  pk.stops = stops.flatMap((s, i) => (haversine([s.lon, s.lat], [pk.lon, pk.lat]) < pk.radius + 60 ? [i] : []));
}

// ---------- write network.json ----------
const network: Network = {
  version: 1,
  generatedAt: new Date().toISOString(),
  osmBase: routesRaw.osm3s.timestamp_osm_base,
  attribution: "Route data © OpenStreetMap contributors (ODbL). Speeds and frequencies estimated from the 2019 GoMetro/World Bank Kigali survey.",
  routes,
  patterns,
  stops,
  parks,
};
const pub = join(ROOT, "public", "data");
mkdirSync(pub, { recursive: true });
writeFileSync(join(pub, "network.json"), JSON.stringify(network));
writeFileSync(join(pub, "places.json"), JSON.stringify(places));

// ---------- GTFS export (frequency-based) ----------
const csv = (rows: (string | number | null)[][]) =>
  rows.map((r) => r.map((v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))).join(",")).join("\n") + "\n";

const agencies = [...new Set(routes.map((r) => r.operator))];
const agencyId = (op: string) => slug(op) || "kigali";
const gtfs: Record<string, string> = {};
gtfs["agency.txt"] = csv([
  ["agency_id", "agency_name", "agency_url", "agency_timezone", "agency_lang"],
  ...agencies.map((a) => [agencyId(a), a, a === "KBS" ? "https://kigalibusservices.rw" : "https://ecofleet.rw", "Africa/Kigali", "rw"]),
]);
gtfs["routes.txt"] = csv([
  ["route_id", "agency_id", "route_short_name", "route_long_name", "route_type", "route_color", "route_text_color"],
  ...routes.map((r) => [r.ref, agencyId(r.operator), r.ref, r.name, 3, r.color.slice(1), "FFFFFF"]),
]);
gtfs["stops.txt"] = csv([
  ["stop_id", "stop_name", "stop_lat", "stop_lon"],
  ...stops.filter((_, i) => patterns.some((p) => p.stops.includes(i))).map((s) => [s.id, s.name, s.lat, s.lon]),
]);
gtfs["calendar.txt"] = csv([
  ["service_id", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "start_date", "end_date"],
  ["daily", 1, 1, 1, 1, 1, 1, 1, "20260101", "20271231"],
]);
const shapeRows: (string | number)[][] = [["shape_id", "shape_pt_lat", "shape_pt_lon", "shape_pt_sequence", "shape_dist_traveled"]];
const tripRows: (string | number | null)[][] = [["route_id", "service_id", "trip_id", "trip_headsign", "shape_id"]];
const stRows: (string | number)[][] = [["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence", "shape_dist_traveled", "timepoint"]];
const freqRows: (string | number)[][] = [["trip_id", "start_time", "end_time", "headway_secs", "exact_times"]];
const gtfsTime = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.round(s % 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};
for (const p of patterns) {
  const r = routes.find((x) => x.ref === p.ref)!;
  const line = decodePolyline(p.shape);
  const cum = cumulative(line);
  line.forEach((pt, i) => shapeRows.push([p.id, pt[1], pt[0], i + 1, Math.round(cum[i])]));
  for (const b of BANDS) {
    const tripId = `${p.id}_${b.band}`;
    const hw = headwayMin(r.headway, b.band)!;
    const v = (r.speedKmh * (b.band === "amPeak" ? 1 : b.band === "pmPeak" ? 0.92 : b.band === "midday" ? 1.08 : 1.22)) / 3.6;
    tripRows.push([r.ref, "daily", tripId, p.to, p.id]);
    freqRows.push([tripId, gtfsTime(b.start), gtfsTime(b.end), hw * 60, 0]);
    p.stops.forEach((si, k) => {
      const t = b.start + (p.dists[k] - p.dists[0]) / v + Math.max(0, k - 1) * DWELL_S + (k > 0 ? DWELL_S : 0) * 0;
      stRows.push([tripId, gtfsTime(t), gtfsTime(t + (k > 0 && k < p.stops.length - 1 ? DWELL_S : 0)), stops[si].id, k + 1, p.dists[k], 0]);
    });
  }
}
gtfs["shapes.txt"] = csv(shapeRows);
gtfs["trips.txt"] = csv(tripRows);
gtfs["stop_times.txt"] = csv(stRows);
gtfs["frequencies.txt"] = csv(freqRows);
gtfs["fare_attributes.txt"] = csv([
  ["fare_id", "price", "currency_type", "payment_method", "transfers"],
  ...routes.filter((r) => r.fare != null).map((r) => [`f${r.ref}`, r.fare, "RWF", 1, 0]),
]);
gtfs["fare_rules.txt"] = csv([["fare_id", "route_id"], ...routes.filter((r) => r.fare != null).map((r) => [`f${r.ref}`, r.ref])]);
gtfs["feed_info.txt"] = csv([
  ["feed_publisher_name", "feed_publisher_url", "feed_lang", "feed_version"],
  ["K-connect (data © OpenStreetMap contributors, ODbL)", "https://k-connect-sigma.vercel.app", "en", network.generatedAt.slice(0, 10)],
]);

// minimal zip writer (deflate)
function zip(files: Record<string, string>): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, "utf8");
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const nameBuf = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(0, 10);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    local.push(lh, nameBuf, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(0, 12);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(ch, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}
mkdirSync(join(ROOT, "public", "gtfs"), { recursive: true });
writeFileSync(join(ROOT, "public", "gtfs", "k-connect-gtfs.zip"), zip(gtfs));

// ---------- report ----------
const size = (f: string) => (readFileSync(f).length / 1024).toFixed(0) + " KB";
console.log(`routes ${routes.length}, patterns ${patterns.length}, stops ${stops.length} (${stops.filter((s) => s.approx).length} named approximately), parks ${parks.length}, places ${places.length}`);
console.log(`network.json ${size(join(pub, "network.json"))}, places.json ${size(join(pub, "places.json"))}, gtfs zip ${size(join(ROOT, "public", "gtfs", "k-connect-gtfs.zip"))}`);
console.log(`parks: ${parks.map((p) => `${p.name}(${p.radius}m,${p.stops.length} stops)`).join(", ")}`);
console.log(`hh check: ${hhmm(BANDS[0].start)}–${hhmm(BANDS[BANDS.length - 1].end)}`);
if (warnings.length) console.log(`\n${warnings.length} warnings:\n` + warnings.join("\n"));
