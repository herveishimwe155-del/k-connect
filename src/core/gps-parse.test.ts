import { describe, expect, it } from "vitest";
import { parseGps } from "./gps-parse.ts";

const q = (s: string) => new URLSearchParams(s);

describe("reading tracker positions", () => {
  it("reads the OsmAnd / Traccar protocol (speed in knots, unix time)", () => {
    const f = parseGps(q("id=8612&lat=-1.9497&lon=30.1265&timestamp=1791800000&speed=10&bearing=90&accuracy=8"), null)!;
    expect(f).toMatchObject({ id: "8612", lat: -1.9497, lon: 30.1265, heading: 90, accuracy: 8 });
    expect(f.speed).toBeCloseTo(5.14, 2);
    expect(f.time?.getTime()).toBe(1791800000 * 1000);
  });

  it("reads the Traccar Client app's JSON (speed in m/s)", () => {
    const f = parseGps(q(""), {
      device_id: "phone-12",
      location: { timestamp: "2026-10-12T10:00:00Z", coords: { latitude: -1.95, longitude: 30.1, speed: 6, heading: 180, accuracy: 5 } },
    })!;
    expect(f).toMatchObject({ id: "phone-12", lat: -1.95, lon: 30.1, speed: 6, heading: 180, accuracy: 5 });
    expect(f.time?.toISOString()).toBe("2026-10-12T10:00:00.000Z");
  });

  it("reads Traccar server forwarding (speed in knots)", () => {
    const f = parseGps(q(""), { device: { uniqueId: "351234567890" }, position: { latitude: -1.94, longitude: 30.06, speed: 20, course: 45, fixTime: "2026-10-12T10:00:00Z" } })!;
    expect(f.id).toBe("351234567890");
    expect(f.speed).toBeCloseTo(10.29, 2);
    expect(f.heading).toBe(45);
  });

  it("reads plain JSON (speed in m/s, time in milliseconds)", () => {
    const f = parseGps(q(""), { id: "bus-7", lat: -1.95, lon: 30.1, speed: 8, heading: 10, time: 1791800000000 })!;
    expect(f).toMatchObject({ id: "bus-7", speed: 8, heading: 10 });
    expect(f.time?.getTime()).toBe(1791800000000);
  });

  it("refuses a message without a position", () => {
    expect(parseGps(q("id=1&speed=3"), null)).toBeNull();
    expect(parseGps(q(""), { position: { latitude: "x" } })).toBeNull();
  });
});
