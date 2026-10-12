import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { estimatedVehicle } from "./demo-sim.ts";
import { indexNetwork } from "./network.ts";
import { SMS_MAX, ascii, parseSms, smsReply } from "./sms.ts";
import type { Network } from "./types.ts";

const ix = indexNetwork(JSON.parse(readFileSync(join(import.meta.dirname, "..", "..", "public", "data", "network.json"), "utf8")) as Network);
// a weekday, 10:00 in Kigali
const now = Date.UTC(2026, 9, 13, 8, 0, 0);
const plainAscii = (s: string) => /^[\x20-\x7e\n]*$/.test(s);

describe("reading a rider's text", () => {
  it("finds the route and the bus park, in Kinyarwanda", () => {
    const q = parseSms(ix, "BISI 302 Kimironko");
    expect(q.lang).toBe("rw");
    expect(q.route).toBe("302");
    expect(q.place).toMatchObject({ kind: "park", id: "kimironko" });
  });

  it("answers in English when the text is in English", () => {
    const q = parseSms(ix, "bus remera");
    expect(q.lang).toBe("en");
    expect(q.route).toBeNull();
    expect(q.place?.name).toMatch(/Remera/);
  });

  it("ignores accents, capitals and punctuation", () => {
    expect(parseSms(ix, "  Bisi,  KIMIRONKO!! ").place?.id).toBe("kimironko");
  });

  it("covers both sides of the road for a stop name", () => {
    const q = parseSms(ix, "bisi chez lando");
    expect(q.place?.kind).toBe("stop");
    expect(q.place?.stops.length).toBeGreaterThanOrEqual(1);
  });
});

describe("the reply", () => {
  it("explains how to use it when the text is empty", () => {
    const r = smsReply(ix, parseSms(ix, "BISI"), [], now);
    expect(r).toContain("BISI Kimironko");
    expect(r.length).toBeLessThanOrEqual(SMS_MAX);
  });

  it("says when a place is not found", () => {
    const r = smsReply(ix, parseSms(ix, "bus zzzzqq"), [], now);
    expect(r).toContain("couldn't find");
  });

  it("gives usual frequencies when no real bus is on the road", () => {
    const r = smsReply(ix, parseSms(ix, "BISI Kimironko"), [], now);
    expect(r).toMatch(/^K-connect Kimironko/);
    expect(r).toMatch(/buri \d+min/);
    expect(r.length).toBeLessThanOrEqual(SMS_MAX);
    expect(plainAscii(r)).toBe(true);
  });

  it("gives ~minutes for a bus a bus park agent saw leave", () => {
    const g = ix.patterns.get("4227237")!; // 302 Kimironko → CBD
    const stop = ix.net.stops[g.pattern.stops[g.pattern.dists.findIndex((d) => d > 2500)]];
    const v = estimatedVehicle(g, "dep-1", now - 60_000, now, { crowding: null, plate: null })!;
    const r = smsReply(ix, parseSms(ix, `bus 302 ${stop.name}`), [v], now);
    expect(r).toMatch(/302>.*: ~\d+min/);
    expect(r).toContain("~ is estimated");
    expect(plainAscii(r)).toBe(true);
  });

  it("says when a route doesn't stop at the place", () => {
    const r = smsReply(ix, parseSms(ix, "bus 101 Kimironko"), [], now);
    expect(r).toContain("doesn't stop at Kimironko");
  });

  it("answers a route number on its own", () => {
    const r = smsReply(ix, parseSms(ix, "bisi 302"), [], now);
    expect(r).toMatch(/^K-connect 302/);
    expect(r.length).toBeLessThanOrEqual(SMS_MAX);
  });

  it("never sends characters that would double the SMS cost", () => {
    expect(ascii("Kimironko ↔ Nyabugogo · Café")).toBe("Kimironko - Nyabugogo Cafe");
    for (const p of ix.net.parks) {
      const r = smsReply(ix, parseSms(ix, `bisi ${p.name}`), [], now);
      expect(plainAscii(r)).toBe(true);
      expect(r.length).toBeLessThanOrEqual(SMS_MAX);
    }
  });
});
