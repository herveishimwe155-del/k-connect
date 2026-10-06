// Checks arrival alerts end to end on the server: subscribe → confirmation push → a live bus
// approaches → the alert push is sent once. Uses a dummy push endpoint that accepts anything.
// Run: node scripts/test-alerts.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cumulative, decodePolyline, pointAt } from "../src/core/geo.ts";
import type { Network } from "../src/core/types.ts";
import { b64uEncode } from "../src/core/webpush.ts";
import { rpcRetry as rpc, SUPABASE_URL, type RpcResult } from "../src/lib/api.ts";

const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const net: Network = JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8"));
const pattern = net.patterns.find((p) => p.id === "4227237")!; // 302 Kimironko → CBD
const k = pattern.dists.findIndex((d) => d > 5000);
const line = decodePolyline(pattern.shape);
const cum = cumulative(line);
const at = (d: number) => {
  const [lon, lat] = pointAt(line, cum, d).pos;
  return { p_lat: lat, p_lon: lon };
};
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const fn = async (body: unknown) => {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/kc-alerts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return (await r.json()) as Record<string, unknown>;
};

// a real P-256 key + auth secret like a browser would create
const kp = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
const endpoint = `https://httpbin.org/status/201?kconnect-test=${Date.now()}`;
const sub = {
  endpoint,
  keys: { p256dh: b64uEncode(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey))), auth: b64uEncode(crypto.getRandomValues(new Uint8Array(16))) },
};

const bad = await rpc<RpcResult>("kc_alert_subscribe", { p_sub: sub, p_pattern: pattern.id, p_stop_k: 999, p_minutes: 5, p_lang: "en" });
check("alert for a stop the route doesn't have is refused", bad.error === "unknown_stop", bad);

const s = await rpc<RpcResult>("kc_alert_subscribe", { p_sub: sub, p_pattern: pattern.id, p_stop_k: k, p_minutes: 10, p_lang: "rw" });
check("alert subscription created", s.ok && typeof s.id === "number", s);

const conf = await fn({ confirm: s.id, endpoint });
check("confirmation push accepted by the push service", conf.ok === true && conf.status === 201, conf);
const conf2 = await fn({ confirm: s.id, endpoint });
check("confirmation is only sent once", conf2.ok === false, conf2);

let run = await fn({});
check("no alert while no live bus is near", run.sent === 0 && Number(run.checked) >= 1, run);

// a conductor 1.5 km before the stop → well within 10 minutes
const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin", { p_pass: pass, p_action: action, p_args: args });
const c = await admin("add_conductor", { name: "Alert-test conductor", operator: "TEST" });
const login = await rpc<RpcResult>("kc_conductor_login", { p_code: c.code });
const trip = await rpc<RpcResult>("kc_trip_start", { p_token: login.token, p_pattern: pattern.id, p_plate: "TEST ALERT" });
const rep = await rpc<RpcResult>("kc_trip_report", { p_token: login.token, p_trip: trip.tripId, ...at(pattern.dists[k] - 1500), p_accuracy: 10, p_speed: 6 });
check("test bus is on the road", rep.ok === true && rep.offRoute === false, rep);

run = await fn({});
check("alert sent when the live bus is within 10 minutes", Number(run.sent) >= 1, run);
run = await fn({});
check("alert is sent only once", run.sent === 0, run);

const cancel = await rpc<RpcResult>("kc_alert_cancel", { p_id: s.id, p_endpoint: endpoint });
check("alert can be cancelled", cancel.ok === true, cancel);

await rpc("kc_trip_end", { p_token: login.token, p_trip: trip.tripId });
await admin("set_conductor_active", { id: c.id, active: false });
console.log(failures ? `\n${failures} check(s) failed` : "\nAll alert checks passed.");
process.exitCode = failures ? 1 : 0;
