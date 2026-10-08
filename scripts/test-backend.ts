// End-to-end check of the live backend (conductor sign-in → trip → positions → live feed → end).
// Uses the owner's admin passcode from .admin-passcode.txt. Creates a test conductor and
// deactivates it at the end. Run: node scripts/test-backend.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cumulative, decodePolyline, pointAt } from "../src/core/geo.ts";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const net: Network = JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8"));
const pattern = net.patterns.find((p) => p.ref === "302")!;
const line = decodePolyline(pattern.shape);
const cum = cumulative(line);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, cond: boolean, detail?: unknown) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!cond) failures++;
};
type Live = { t: number; v: [string, string, number, number, number, string, string | null, number, string | null][] };

const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin", { p_pass: pass, p_action: action, p_args: args });

check("admin passcode accepted", (await admin("check")).ok);
check("wrong admin passcode refused", !(await rpc<RpcResult>("kc_admin", { p_pass: "wrong", p_action: "check" })).ok);

const added = await admin("add_conductor", { name: "Test conductor (automated check)", operator: "TEST" });
check("conductor created with a code", added.ok && typeof added.code === "string", added);
const conductorId = added.id as string;

check("bad conductor code refused", (await rpc<RpcResult>("kc_conductor_login", { p_code: "AAAA-AAAA" })).error === "bad_code");
const login = await rpc<RpcResult>("kc_conductor_login", { p_code: String(added.code).toLowerCase() });
check("conductor signs in (code is case-insensitive)", login.ok && typeof login.token === "string", login);
const token = login.token as string;

const me = await rpc<RpcResult>("kc_conductor_me", { p_token: token });
check("conductor session works", me.ok && me.name === "Test conductor (automated check)", me);

const start = await rpc<RpcResult>("kc_trip_start", { p_token: token, p_pattern: pattern.id, p_plate: "test 001" });
check("trip started", start.ok, start);
const trip = start.tripId as string;

// four positions ~40 m apart (about 18 m/s, a realistic bus speed) along route 302, starting 1.5 km in
const alongs: number[] = [];
for (let i = 0; i < 4; i++) {
  if (i) await sleep(2200);
  const d = 1500 + i * 40;
  const [lon, lat] = pointAt(line, cum, d).pos;
  // offset a few metres sideways like real GPS
  const r = await rpc<RpcResult>("kc_trip_report", { p_token: token, p_trip: trip, p_lat: lat + 0.00003, p_lon: lon, p_accuracy: 12, p_speed: null });
  check(`position ${i + 1} accepted on route`, r.ok && r.offRoute === false && Math.abs(Number(r.along) - d) < 40, { r, expected: d });
  alongs.push(Number(r.along));
}
// two reports at the same moment: the second must be refused
await sleep(2200);
const [fLon, fLat] = pointAt(line, cum, 1630).pos;
const pair = await Promise.all([0, 1].map(() => rpc<RpcResult>("kc_trip_report", { p_token: token, p_trip: trip, p_lat: fLat, p_lon: fLon, p_accuracy: 10 })));
check("reports faster than every 2 s are refused", pair.some((r) => r.error === "too_fast") && pair.some((r) => r.ok), pair);
alongs.push(1630);

const crowd = await rpc<RpcResult>("kc_trip_crowding", { p_token: token, p_trip: trip, p_level: "full" });
check("crowding set", crowd.ok, crowd);

let live = await rpc<Live>("kc_live");
const row = live.v.find((x) => x[0] === trip);
check("bus appears in the live feed", !!row, live);
check("live feed has position, plate and crowding", !!row && Math.abs(row[2] - alongs[alongs.length - 1]) < 5 && row[8] === "TEST 001" && row[6] === "full" && row[5] === "conductor", row);
check("live feed exposes no conductor identity", !JSON.stringify(live).includes("Test conductor"));

// someone else's token cannot report for this trip
const other = await rpc<RpcResult>("kc_trip_report", { p_token: "not-a-token", p_trip: trip, p_lat: -1.95, p_lon: 30.06 });
check("unknown token refused", other.error === "signed_out", other);

// a position 2 km away from the route → off route, hidden from the live feed
await sleep(2200);
const off = await rpc<RpcResult>("kc_trip_report", { p_token: token, p_trip: trip, p_lat: -1.99, p_lon: 30.02 });
check("off-route position flagged", off.ok && off.offRoute === true, off);
live = await rpc<Live>("kc_live");
check("off-route bus hidden from riders", !live.v.some((x) => x[0] === trip));
await sleep(2200);
const back = pointAt(line, cum, 1700).pos;
const backR = await rpc<RpcResult>("kc_trip_report", { p_token: token, p_trip: trip, p_lat: back[1], p_lon: back[0], p_accuracy: 10 });
check("back on route", backR.ok && backR.offRoute === false, backR);

const end = await rpc<RpcResult>("kc_trip_end", { p_token: token, p_trip: trip });
check("trip ended", end.ok, end);
live = await rpc<Live>("kc_live");
check("ended bus leaves the live feed", !live.v.some((x) => x[0] === trip));

const overview = await admin("overview");
check("admin overview works", overview.ok && Array.isArray(overview.conductors), overview.error);

const deact = await admin("set_conductor_active", { id: conductorId, active: false });
check("test conductor deactivated", deact.ok);
check("deactivated conductor's session no longer works", (await rpc<RpcResult>("kc_conductor_me", { p_token: token })).error === "signed_out");

const cfg = await rpc<RpcResult>("kc_config");
check("public config readable", cfg.demoMode === "map" && Array.isArray(cfg.alerts), cfg);

const stats = await rpc<RpcResult>("kc_admin_stats", { p_pass: pass });
check("control centre statistics work", stats.ok && Array.isArray(stats.days) && (stats.days as unknown[]).length === 30, stats.error);
check("statistics refuse a wrong passcode", (await rpc<RpcResult>("kc_admin_stats", { p_pass: "wrong" })).error === "bad_passcode");
const cleaned = await rpc<RpcResult>("kc_admin_cleanup_tests", { p_pass: pass });
check("test conductor and its trips removed", cleaned.ok && Number(cleaned.removed) >= 1, cleaned);

console.log(failures ? `\n${failures} check(s) failed` : "\nAll backend checks passed.");
process.exitCode = failures ? 1 : 0;
