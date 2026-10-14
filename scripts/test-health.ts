// Database checks for launch readiness: phones reporting errors, the owner's System health panel,
// erasing a driver completely, and the cached live-bus address.
// Usage: node scripts/test-health.ts [site, default http://localhost:3100]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Health } from "../src/components/admin/Health.tsx";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const base = process.argv[2] ?? "http://localhost:3100";
const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const MSG = `E2E error ${Date.now()}`;

try {
  const empty = await rpc<RpcResult>("kc_client_error", { p: { kind: "test", page: "/map" } });
  check("an error report without a message is refused", empty.ok === false, empty);
  const long = "x".repeat(2000);
  const r = await rpc<RpcResult>("kc_client_error", { p: { kind: "test", message: MSG, page: `/map${long}`, ua: `Chrome · Android${long}` } });
  check("a phone can report an error (long fields are cut short)", r.ok === true, r);

  const h = await rpc<RpcResult & Partial<Health>>("kc_admin_health", { p_pass: pass });
  check("the System health panel answers", h.ok === true, h);
  check("it shows the error", (h.errors?.top ?? []).some((e) => e.message === MSG && (e.page ?? "").length <= 120), h.errors);
  check("it shows the scheduled jobs", Array.isArray(h.jobs) && h.jobs.some((j) => j.name === "kconnect-alerts"), h.jobs);
  check("it shows the database size", typeof h.database?.sizeMb === "number" && h.database.sizeMb > 0, h.database);
  check("it shows trackers and live buses", typeof h.trackers?.total === "number" && typeof h.live?.drivers === "number", { t: h.trackers, l: h.live });
  const locked = await rpc<RpcResult>("kc_admin_health", { p_pass: "wrong" });
  check("only the owner can see it", locked.ok === false, locked);

  // erasing a driver: name, phone and code go, and the code stops working
  const add = await rpc<RpcResult>("kc_admin_people", { p_pass: pass, p_action: "add", p_args: { role: "driver", name: "E2E Erase Me", phone: "0780000000", operator: "TEST" } });
  check("the owner adds a driver", add.ok === true, add);
  const del = await rpc<RpcResult>("kc_admin_people", { p_pass: pass, p_action: "delete", p_args: { id: add.id } });
  check("and can delete them for good", del.ok === true, del);
  const list = await rpc<RpcResult>("kc_admin_people", { p_pass: pass, p_action: "list", p_args: {} });
  check("they are gone from the list", !(list.people as { id: string }[]).some((p) => p.id === add.id));
  const claim = await rpc<RpcResult>("kc_conductor_login", { p_code: String(add.code).replace("-", "") }).catch((e) => ({ ok: false, error: String(e) }) as RpcResult);
  check("their old code no longer works", claim.ok !== true, claim);

  // the live snapshot through the website, shared for 3 seconds
  const live = await fetch(`${base}/api/live`);
  const body = (await live.json()) as { v?: unknown[] };
  check("the website serves the live snapshot", live.ok && Array.isArray(body.v), body);
  // locally the header says s-maxage=3; on Vercel the network keeps that for itself and reports HIT/STALE/MISS
  const shared = (live.headers.get("cache-control") ?? "").includes("s-maxage=3") || /HIT|STALE|MISS|PRERENDER/.test(live.headers.get("x-vercel-cache") ?? "");
  check("and lets the network share it for 3 seconds", shared, { cc: live.headers.get("cache-control"), vercel: live.headers.get("x-vercel-cache") });

  // security headers on every page
  const page = await fetch(`${base}/privacy`);
  const csp = page.headers.get("content-security-policy") ?? "";
  check("pages carry security rules", csp.includes("frame-ancestors 'none'") && page.headers.get("x-content-type-options") === "nosniff", csp);
  const missing = await fetch(`${base}/no-such-page`);
  check("a wrong link shows the K-connect 404 page", missing.status === 404 && (await missing.text()).includes("K-connect"));
} finally {
  await rpc("kc_admin_cleanup_tests", { p_pass: pass });
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll launch-readiness checks passed.");
process.exitCode = failures ? 1 : 0;
