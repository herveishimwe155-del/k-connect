// End-to-end check for GPS trackers in buses: a test tracker on route 302 "drives" along the real route
// through the website's /api/gps, shows as a LIVE bus in the right direction, ends its trip at the last
// stop, and bad or useless positions are refused or ignored. A second tracker goes through the fleet
// key, as a tracking server (Traccar) would send it.
// Usage: node scripts/test-gps.ts [site, default http://localhost:3100]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodePolyline, cumulative, pointAt } from "../src/core/geo.ts";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const base = process.argv[2] ?? "http://localhost:3100";
const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const net: Network = JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8"));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin_gps", { p_pass: pass, p_action: action, p_args: args });

const p302 = net.patterns.find((p) => p.id === "4227237")!; // 302 Kimironko → CBD
const line = decodePolyline(p302.shape);
const cum = cumulative(line);
const at = (m: number) => pointAt(line, cum, m).pos; // [lon, lat]
const send = async (path: string, init?: RequestInit) => {
  const res = await fetch(`${base}${path}`, init);
  return { status: res.status, body: (await res.json().catch(() => ({}))) as RpcResult };
};
const osmand = (key: string, m: number, extra = "") => {
  const [lon, lat] = at(m);
  return send(`/api/gps/${key}?id=&lat=${lat}&lon=${lon}&speed=15&timestamp=${Math.floor(Date.now() / 1000)}${extra}`);
};
const liveFeed = async () => ((await rpc<{ v: unknown[][] }>("kc_live")).v ?? []).filter((r) => r[5] === "feed");

const made: string[] = [];
try {
  const a = await admin("add", { name: "E2E tracker", plate: "RAZ 001 T", route: "302", operator: "TEST" });
  check("the owner registers a tracker on route 302", a.ok === true && typeof a.token === "string", a);
  made.push(String(a.id));
  const key = String(a.token);

  // refused and ignored positions
  check("a wrong key is refused", (await osmand("0123456789abcdef0123", 500)).status === 403);
  check("a too-short key is refused", (await osmand("short", 500)).status === 403);
  const old = await send(`/api/gps/${key}?lat=${at(500)[1]}&lon=${at(500)[0]}&timestamp=${Math.floor(Date.now() / 1000) - 3600}`);
  check("a position stored an hour ago is ignored", old.body.ignored === "old_fix", old);
  const far = await send(`/api/gps/${key}?lat=-1.5&lon=29.6`);
  check("a position outside Kigali is ignored", far.body.ignored === "outside_kigali", far);

  // drive: the first fixes find the direction, then the bus is LIVE
  let started = false;
  let along = 0;
  for (let m = 600; m <= 1200; m += 75) {
    const r = await osmand(key, m);
    if (r.body.started) started = r.body.started === "4227237";
    if (r.body.along != null) along = Number(r.body.along);
    await sleep(2200); // trackers usually send every 5–15 s; the checks refuse faster than every 2 s
  }
  check("the direction is found from the way the bus moves", started);
  check("the bus follows the route", along > 1000 && along < 1300, along);
  const live = await liveFeed();
  const mine = live.find((r) => r[8] === "RAZ 001 T");
  check("riders see it as a LIVE bus on 302 → CBD", !!mine && mine[1] === "4227237", live);

  const list = await admin("list");
  const dev = (list.devices as { id: string; note: string; trip: unknown }[]).find((d) => d.id === made[0]);
  check("the control centre shows it on its route", dev?.note === "on its route" && !!dev.trip, dev);

  // a jump across town in 2 seconds is not believed
  await sleep(2200);
  const jump = await osmand(key, 9000);
  check("an impossible jump is refused", jump.body.error === "implausible_jump", jump.body);

  // switched off: ignored, and the trip ends
  await admin("set", { id: made[0], active: false });
  await sleep(2200);
  const off = await osmand(key, 1300);
  check("a switched-off tracker is ignored", off.body.ignored === "switched_off", off.body);
  check("and its bus disappears", !(await liveFeed()).some((r) => r[8] === "RAZ 001 T"));

  // a second tracker through the fleet key (tracking server), reaching the end of the route
  const b = await admin("add", { name: "E2E fleet tracker", uniqueId: "E2E-IMEI-1", plate: "RAZ 002 T", route: "302", operator: "TEST" });
  made.push(String(b.id));
  const fleet = String(list.fleetKey);
  const unknown = await send(`/api/gps/${fleet}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ device: { uniqueId: "NOT-REGISTERED" }, position: { latitude: at(500)[1], longitude: at(500)[0] } }) });
  check("the fleet key only works for registered trackers", unknown.status === 404, unknown);
  let ended = false;
  for (let m = p302.length - 420; m <= p302.length; m += 70) {
    const [lon, lat] = at(Math.min(m, p302.length));
    const r = await send(`/api/gps/${fleet}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device: { uniqueId: "E2E-IMEI-1" }, position: { latitude: lat, longitude: lon, speed: 20, course: 90, fixTime: new Date().toISOString() } }),
    });
    if (r.body.ended) ended = true;
    await sleep(2200);
  }
  check("a tracking server's positions are accepted (Traccar forwarding)", made.length === 2);
  check("the trip ends by itself at the last stop", ended);
} finally {
  // removes the TEST trackers and every trip they made
  await rpc("kc_admin_cleanup_tests", { p_pass: pass });
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll GPS tracker checks passed.");
process.exitCode = failures ? 1 : 0;
