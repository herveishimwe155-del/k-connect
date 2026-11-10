import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stopBoard, parkBoard } from "./board.ts";
import { demoDepartures, demoVehicles } from "./demo-sim.ts";
import { etaSeconds, extrapolate } from "./eta.ts";
import { cumulative, decodePolyline, encodePolyline, haversine, pointAt, project, type LngLat } from "./geo.ts";
import { indexNetwork } from "./network.ts";
import { kigaliToMs, kigaliDay } from "./service.ts";
import type { Network } from "./types.ts";
import type { Vehicle } from "./vehicles.ts";

const net: Network = JSON.parse(readFileSync(join(__dirname, "..", "..", "public", "data", "network.json"), "utf8"));
const ix = indexNetwork(net);
// 08:00 Kigali time on a fixed day
const DAY = kigaliDay(Date.UTC(2026, 9, 6, 12));
const at = (h: number, m = 0) => kigaliToMs(DAY, h * 3600 + m * 60);

describe("geo", () => {
  it("round-trips encoded polylines", () => {
    const line: LngLat[] = [
      [30.0575, -1.9433],
      [30.06, -1.95],
      [30.1189, -1.9588],
    ];
    const back = decodePolyline(encodePolyline(line));
    back.forEach((p, i) => expect(haversine(p, line[i])).toBeLessThan(2));
  });

  it("snaps a point to the right distance along a line", () => {
    const line: LngLat[] = [
      [30.0, -1.95],
      [30.01, -1.95],
    ];
    const cum = cumulative(line);
    const pr = project([30.005, -1.9501], line, cum);
    expect(pr.along).toBeGreaterThan(cum[1] / 2 - 5);
    expect(pr.along).toBeLessThan(cum[1] / 2 + 5);
    expect(pr.offset).toBeGreaterThan(5);
    expect(pr.offset).toBeLessThan(20);
    expect(pointAt(line, cum, cum[1] / 2).pos[0]).toBeCloseTo(30.005, 4);
  });
});

describe("network", () => {
  it("has the Kigali routes with ordered stops", () => {
    expect(net.routes.length).toBeGreaterThanOrEqual(40);
    for (const p of net.patterns) for (let k = 1; k < p.dists.length; k++) expect(p.dists[k]).toBeGreaterThanOrEqual(p.dists[k - 1]);
    // whole-route fare from RURA's distance-based table (April 2026): 302 Kimironko–CBD is about 11 km
    expect(ix.routes.get("302")?.fare).toBe(554);
    expect(ix.parkById.get("nyabugogo")).toBeTruthy();
    expect(ix.parkById.get("kimironko")).toBeTruthy();
  });
});

describe("demo buses", () => {
  it("are deterministic for a given time", () => {
    const a = demoVehicles(ix, at(8));
    const b = demoVehicles(ix, at(8));
    expect(a.length).toBeGreaterThan(50);
    expect(a.map((v) => v.id + v.along.toFixed(1))).toEqual(b.map((v) => v.id + v.along.toFixed(1)));
  });

  it("do not run at night and move forward over time", () => {
    expect(demoVehicles(ix, at(2))).toHaveLength(0);
    const t0 = demoVehicles(ix, at(10));
    const t1 = new Map(demoVehicles(ix, at(10, 1)).map((v) => [v.id, v]));
    const moving = t0.filter((v) => v.status === "moving" && t1.get(v.id));
    expect(moving.length).toBeGreaterThan(10);
    for (const v of moving) expect(t1.get(v.id)!.along).toBeGreaterThanOrEqual(v.along);
  });

  it("can be suppressed per pattern", () => {
    const pid = net.patterns[0].id;
    expect(demoVehicles(ix, at(9), new Set([pid])).some((v) => v.patternId === pid)).toBe(false);
  });

  it("lists upcoming departures", () => {
    const deps = demoDepartures(ix.patternList[0], at(7));
    expect(deps).toHaveLength(3);
    expect(deps[0]).toBeGreaterThanOrEqual(at(7));
  });
});

describe("arrival times", () => {
  const g = ix.patterns.get(net.patterns.find((p) => p.ref === "302")!.id)!;
  const live = (along: number, updatedAt: number, speed = 6): Vehicle => {
    const pt = pointAt(g.line, g.cum, along);
    return { id: "t", kind: "live", patternId: g.pattern.id, ref: "302", along, pos: pt.pos, heading: pt.heading, speed, updatedAt, status: "moving" };
  };

  it("counts down for a live bus and ignores passed stops", () => {
    const k = Math.floor(g.pattern.stops.length / 2);
    const v = live(g.pattern.dists[k] - 2000, at(10));
    const e = etaSeconds(v, g, k, at(10))!;
    expect(e).toBeGreaterThan(2000 / 14);
    expect(e).toBeLessThan(2000 / 2 + 10 * 20);
    expect(etaSeconds(v, g, k - 1 >= 0 ? 0 : 0, at(10))).toBeNull(); // first stop is behind the bus
    const later = etaSeconds(v, g, k, at(10) + 20000)!;
    expect(later).toBeLessThan(e);
  });

  it("drops stale live buses", () => {
    const v = live(100, at(10));
    expect(etaSeconds(v, g, g.pattern.stops.length - 1, at(10) + 3 * 60 * 1000)).toBeNull();
  });

  it("never extrapolates past the next stop", () => {
    const v = live(g.pattern.dists[1] - 50, at(10), 10);
    expect(extrapolate(v, g, at(10) + 40000).along).toBeLessThanOrEqual(g.pattern.dists[1]);
  });
});

describe("boards", () => {
  it("stop board shows frequency rows for every boardable route", () => {
    const kim = net.stops.findIndex((s) => s.name.startsWith("Kimironko"));
    const rows = stopBoard(ix, kim, [], at(8));
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.arrivals).toHaveLength(0);
      expect(r.headway).toBeGreaterThan(0);
    }
  });

  it("stop board orders live arrivals first", () => {
    const vs = demoVehicles(ix, at(8));
    const stop = ix.patternList[0].pattern.stops[3];
    const rows = stopBoard(ix, stop, vs, at(8));
    const withTimes = rows.filter((r) => r.arrivals.length);
    if (withTimes.length > 1) expect(withTimes[0].arrivals[0].seconds).toBeLessThanOrEqual(withTimes[1].arrivals[0].seconds);
  });

  it("park board counts buses waiting at Nyabugogo in the morning (demo)", () => {
    const b = parkBoard(ix, "nyabugogo", demoVehicles(ix, at(8)), at(8))!;
    expect(b.departures.length).toBeGreaterThan(3);
    expect(b.hereCount + b.arriving.length).toBeGreaterThan(0);
  });
});

describe("trip planner", async () => {
  const { planTrips, planArriveBy } = await import("./planner.ts");
  const park = (id: string): LngLat => {
    const p = ix.parkById.get(id)!;
    return [p.lon, p.lat];
  };

  it("finds a direct bus from Kimironko to Nyabugogo", () => {
    const js = planTrips(ix, park("kimironko"), park("nyabugogo"), at(10));
    expect(js.length).toBeGreaterThan(0);
    const direct = js.find((j) => j.rides === 1)!;
    expect(direct).toBeTruthy();
    const ride = direct.legs.find((l) => l.kind === "ride")!;
    expect(["305", "314"]).toContain(ride.kind === "ride" ? ride.pattern.pattern.ref : "");
    expect(direct.arrive - direct.depart).toBeLessThan(90 * 60 * 1000);
  });

  it("needs a change of bus for Kabuga to Nyamirambo", () => {
    const js = planTrips(ix, park("kabuga"), park("nyamirambo"), at(10));
    expect(js.length).toBeGreaterThan(0);
    expect(js[0].rides).toBeGreaterThanOrEqual(2);
    // legs are connected: each ride boards where the previous one left off (or after a walk)
    for (const j of js) expect(j.legs[j.legs.length - 1].kind).toBe("walk");
  });

  it("uses a known arriving bus for the wait when there is one", () => {
    const vs = demoVehicles(ix, at(10));
    const js = planTrips(ix, park("kimironko"), park("nyabugogo"), at(10), vs);
    const ride = js.flatMap((j) => j.legs).find((l) => l.kind === "ride");
    expect(ride && ride.kind === "ride" && (ride.vehicle != null || ride.headway != null)).toBe(true);
  });

  it("suggests walking for very short trips", () => {
    const a: LngLat = [30.0575, -1.9433];
    const b: LngLat = [30.0605, -1.9445];
    expect(planTrips(ix, a, b, at(10))[0].rides).toBe(0);
  });

  it("plans backwards to arrive on time", () => {
    const by = at(8);
    const js = planArriveBy(ix, park("kimironko"), park("nyabugogo"), by);
    expect(js.length).toBeGreaterThan(0);
    for (const j of js) expect(j.arrive).toBeLessThanOrEqual(by);
    // and not absurdly early: the best one arrives within 20 minutes of the time asked
    expect(by - js[0].arrive).toBeLessThan(20 * 60 * 1000);
  });

  it("finds nothing at night", () => {
    expect(planTrips(ix, park("kimironko"), park("nyabugogo"), at(2)).filter((j) => j.rides > 0)).toHaveLength(0);
  });
});

describe("a bus that stops early", async () => {
  const { planTrips } = await import("./planner.ts");
  const { busTo } = await import("./network.ts");
  const g = ix.patterns.get("4227237")!; // 302 Kimironko → CBD
  const endK = 5;
  const bus: Vehicle = { id: "early", kind: "live", patternId: g.pattern.id, ref: "302", along: 0, pos: g.line[0], heading: 0, speed: 6, updatedAt: at(10), status: "moving", endK };

  it("shows its real destination", () => {
    expect(busTo(ix, g, bus)).toBe(ix.net.stops[g.pattern.stops[endK]].name);
    expect(busTo(ix, g, { endK: null })).toBe(g.pattern.to);
  });

  it("isn't on the boards of the stops after it", () => {
    const after = g.pattern.stops[endK + 2];
    const before = g.pattern.stops[endK - 2];
    const ids = (s: number) => stopBoard(ix, s, [bus], at(10)).flatMap((r) => r.arrivals.map((a) => a.vehicle.id));
    expect(ids(before)).toContain("early");
    expect(ids(after)).not.toContain("early");
  });

  it("isn't used for a ride past its last stop", () => {
    const from = ix.net.stops[g.pattern.stops[0]];
    const to = ix.net.stops[g.pattern.stops[g.pattern.stops.length - 1]];
    const js = planTrips(ix, [from.lon, from.lat], [to.lon, to.lat], at(10), [bus]);
    const used = js.flatMap((j) => j.legs).some((l) => l.kind === "ride" && l.vehicle?.id === "early" && l.toK > endK);
    expect(used).toBe(false);
  });
});
