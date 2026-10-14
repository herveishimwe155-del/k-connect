import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { chargedKm, fareForKm, rideFare, routeFareRange } from "./fares.ts";
import { indexNetwork } from "./network.ts";
import type { Network } from "./types.ts";

const ix = indexNetwork(JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "public", "data", "network.json"), "utf8")) as Network);

describe("RURA's distance-based fares (April 2026)", () => {
  it("follows the published table", () => {
    expect(fareForKm(1)).toBe(237);
    expect(fareForKm(2)).toBe(237);
    expect(fareForKm(7)).toBe(415);
    expect(fareForKm(10)).toBe(504);
    expect(fareForKm(20)).toBe(948);
    expect(fareForKm(25)).toBe(1112);
  });

  it("matches the table's own formula: base 59.28 RWF/km × factor × km", () => {
    expect(Math.round(59.28 * 4 * 1)).toBe(fareForKm(1));
    expect(Math.round(59.28 * 0.85 * 13)).toBe(fareForKm(13));
  });

  it("charges at least one kilometre and rounds to the nearest", () => {
    expect(chargedKm(150)).toBe(1);
    expect(chargedKm(4340)).toBe(4);
    expect(chargedKm(4600)).toBe(5);
  });

  it("continues past 25 km with the last band's factor", () => {
    expect(fareForKm(27)).toBe(Math.round(59.28 * 0.75 * 27));
  });

  it("agrees with RURA's Nyabugogo–Kabuga example on our map", () => {
    const g = ix.patterns.get("8858656")!; // 102 Nyabugogo → Kabuga
    const at = (name: RegExp) => g.pattern.stops.findIndex((s) => name.test(ix.net.stops[s].name));
    // RURA: Kwa Rasta 285, Rwandex 415, Goodyear 504, Kuri 12 705, Kabuga terminal 1,112
    expect(rideFare(g, 0, at(/Kwa Rasta/))).toBe(285);
    expect(rideFare(g, 0, at(/Rwandex/))).toBe(415);
    expect(rideFare(g, 0, at(/Goodyear/))).toBe(504);
    expect(rideFare(g, 0, at(/Kuri 12/))).toBe(705);
    expect(rideFare(g, 0, g.pattern.stops.length - 1)).toBe(1112);
  });

  it("gives every route a range from the shortest ride to the whole route", () => {
    for (const r of ix.net.routes) {
      const range = routeFareRange(ix.patternList.filter((g) => g.pattern.ref === r.ref))!;
      expect(range.min).toBe(237);
      expect(range.max).toBeGreaterThanOrEqual(237);
    }
  });
});
