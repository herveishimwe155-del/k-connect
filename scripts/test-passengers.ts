// Checks "I'm on this bus": passenger buses appear, riders on the same bus merge, a conductor's bus
// absorbs passengers, and sharing stops at the end of the route. Run: node scripts/test-passengers.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cumulative, decodePolyline, pointAt } from "../src/core/geo.ts";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const net: Network = JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8"));
const pattern = net.patterns.find((p) => p.id === "8115381")!; // 302 CBD → Kimironko
const line = decodePolyline(pattern.shape);
const cum = cumulative(line);
const at = (d: number) => {
  const [lon, lat] = pointAt(line, cum, d).pos;
  return { p_lat: lat, p_lon: lon };
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
type Row = [string, string, number, number, number, string, string | null, number, string | null];
const live = async () => (await rpc<{ v: Row[] }>("kc_live")).v.filter((r) => r[1] === pattern.id);
const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin", { p_pass: pass, p_action: action, p_args: args });

// clean up anything a previous (interrupted) run left on the road
const ov = await admin("overview");
for (const t of (ov.trips as { id: string; plate: string | null; source: string }[]) ?? []) {
  if (t.plate?.startsWith("TEST") || t.source === "passenger") await admin("end_trip", { id: t.id });
}
await sleep(500);

const far = await rpc<RpcResult>("kc_ride_start", { p_pattern: pattern.id, p_lat: -1.99, p_lon: 30.02 });
check("rider far from the route is refused", far.error === "too_far", far);

const a = await rpc<RpcResult>("kc_ride_start", { p_pattern: pattern.id, ...at(3000) });
check("first rider starts sharing", a.ok && !!a.token, a);
let rows = await live();
const trip = rows.find((r) => r[0] === a.tripId);
check("a passenger bus appears for riders", !!trip && trip[5] === "passenger" && trip[7] === 1, rows);

const b = await rpc<RpcResult>("kc_ride_start", { p_pattern: pattern.id, ...at(3040), p_trip: a.tripId });
check("second rider on the same bus joins it", b.ok && b.tripId === a.tripId, b);
rows = await live();
check("the bus shows 2 riders", rows.find((r) => r[0] === a.tripId)?.[7] === 2, rows);

await sleep(2200);
const rep = await rpc<RpcResult>("kc_ride_report", { p_token: a.token, ...at(3080), p_accuracy: 10 });
check("rider position moves the passenger bus", rep.ok && Math.abs(Number(rep.along) - 3080) < 40, rep);

// a conductor starts on this route right next to them → passengers merge into the conductor's bus
const c = await admin("add_conductor", { name: "Passenger-test conductor", operator: "TEST" });
const login = await rpc<RpcResult>("kc_conductor_login", { p_code: c.code });
const ct = await rpc<RpcResult>("kc_trip_start", { p_token: login.token, p_pattern: pattern.id, p_plate: "TEST 302" });
await rpc<RpcResult>("kc_trip_report", { p_token: login.token, p_trip: ct.tripId, ...at(3100), p_accuracy: 10 });
await sleep(2200);
const merge = await rpc<RpcResult>("kc_ride_report", { p_token: b.token, ...at(3110), p_accuracy: 10 });
check("passenger bus merges into the conductor's bus", merge.ok && merge.tripId === ct.tripId && merge.merged === true, merge);
rows = await live();
check("only the conductor's bus remains, with the riders counted", rows.length === 1 && rows[0][0] === ct.tripId && rows[0][7] === 2, rows);

await sleep(2200);
const before = (await rpc<RpcResult>("kc_trip_report", { p_token: login.token, p_trip: ct.tripId, ...at(3200), p_accuracy: 10 })).along;
const r2 = await rpc<RpcResult>("kc_ride_report", { p_token: a.token, ...at(2900), p_accuracy: 10 });
rows = await live();
check("passengers don't move a conductor's bus", r2.ok && Math.abs(rows[0][2] - Number(before)) < 1, { r2, rows, before });

const end = await rpc<RpcResult>("kc_ride_end", { p_token: a.token });
check("a rider can stop sharing", end.ok);
rows = await live();
check("rider count drops", rows[0]?.[7] === 1, rows);

// last rider arrives at the end of the route → sharing stops by itself
await rpc("kc_trip_end", { p_token: login.token, p_trip: ct.tripId });
const d = await rpc<RpcResult>("kc_ride_start", { p_pattern: pattern.id, ...at(pattern.dists.at(-1)! - 400) });
await sleep(2200);
const arrive = await rpc<RpcResult>("kc_ride_report", { p_token: d.token, ...at(pattern.dists.at(-1)!), p_accuracy: 10 });
check("sharing stops at the end of the route", arrive.stop === true && arrive.reason === "arrived", arrive);
rows = await live();
check("finished passenger bus leaves the map", !rows.some((r) => r[0] === d.tripId), rows);

await rpc("kc_ride_end", { p_token: b.token });
await admin("set_conductor_active", { id: c.id, active: false });
// remove the test's own trips so they never count as real use in the control centre
const cleaned = await rpc<RpcResult>("kc_admin_cleanup_tests", { p_pass: pass, p_trips: [a.tripId, d.tripId].filter(Boolean) });
check("test trips removed afterwards", cleaned.ok === true, cleaned);
console.log(failures ? `\n${failures} check(s) failed` : "\nAll passenger checks passed.");
process.exitCode = failures ? 1 : 0;
