// Live checks for drivers and bus agents (talks to the real database, cleans up after itself).
// Usage: node scripts/test-roles.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const PATTERN = "4227237"; // 302 Kimironko → CBD
const PARK = "kimironko";
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const people = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin_people", { p_pass: pass, p_action: action, p_args: args });
const ops = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin_ops", { p_pass: pass, p_action: action, p_args: args });

const ids: string[] = [];
try {
  // admin adds an agent for Kimironko and a driver
  const agent = await people("add", { role: "agent", name: "Test agent (automated check)", operator: "TEST", park: PARK });
  check("admin adds an agent", agent.ok === true && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(String(agent.code)), agent);
  ids.push(String(agent.id));
  const driver = await people("add", { role: "driver", name: "Test driver (automated check)", operator: "TEST" });
  check("admin adds a driver", driver.ok === true, driver);
  ids.push(String(driver.id));

  // sign in tells the app the role
  const al = await rpc<RpcResult>("kc_conductor_login", { p_code: agent.code });
  check("agent signs in with role and park", al.ok === true && al.role === "agent" && al.park === PARK, al);
  const dl = await rpc<RpcResult>("kc_conductor_login", { p_code: driver.code });
  check("driver signs in with role", dl.ok === true && dl.role === "driver", dl);

  // agents cannot start trips; drivers can
  const notDriver = await rpc<RpcResult>("kc_trip_start", { p_token: al.token, p_pattern: PATTERN, p_plate: "RAA 001 T" });
  check("an agent cannot start a bus trip", notDriver.error === "not_driver", notDriver);
  const trip = await rpc<RpcResult>("kc_trip_start", { p_token: dl.token, p_pattern: PATTERN, p_plate: "RAA 002 T" });
  check("a driver starts a trip", trip.ok === true, trip);
  const me = await rpc<RpcResult>("kc_conductor_me", { p_token: dl.token });
  check("driver dashboard data (today, recent, plates)", me.ok === true && (me.today as { trips: number }).trips >= 1 && Array.isArray(me.plates), me);
  // the driver says the bus stops early, then changes it back to the whole route
  const early = await rpc<RpcResult>("kc_trip_set_end", { p_token: dl.token, p_trip: trip.tripId, p_end_k: 5 });
  check("a driver can say the bus stops at an earlier stop", early.ok === true, early);
  const badStop = await rpc<RpcResult>("kc_trip_set_end", { p_token: dl.token, p_trip: trip.tripId, p_end_k: 999 });
  check("a stop that isn't on the route is refused", badStop.ok === false && badStop.error === "bad_stop", badStop);
  const notMine = await rpc<RpcResult>("kc_trip_set_end", { p_token: al.token, p_trip: trip.tripId, p_end_k: 3 });
  check("nobody else can change it", notMine.ok === false, notMine);
  const stored = await rpc<RpcResult>("kc_admin", { p_pass: pass, p_action: "overview", p_args: {} });
  check("the trip is still running", stored.ok === true);
  const whole = await rpc<RpcResult>("kc_trip_set_end", { p_token: dl.token, p_trip: trip.tripId, p_end_k: null });
  check("and back to the whole route", whole.ok === true, whole);
  await rpc("kc_trip_end", { p_token: dl.token, p_trip: trip.tripId });

  // agent records a departure → an ESTIMATED bus in the live feed
  const dep = await rpc<RpcResult>("kc_agent_departure", { p_token: al.token, p_pattern: PATTERN, p_plate: "RAA 003 T", p_crowding: "some" });
  check("agent records a departure", dep.ok === true, dep);
  const dup = await rpc<RpcResult>("kc_agent_departure", { p_token: al.token, p_pattern: PATTERN, p_plate: "RAA 003 T", p_crowding: "some" });
  check("a double tap is recorded once", dup.error === "duplicate", dup);
  const live = await rpc<{ v: unknown[][] }>("kc_live");
  const row = live.v.find((r) => r[0] === `dep-${dep.id}`);
  check("the departure is in the live feed as an agent bus", !!row && row[5] === "agent" && row[8] === "RAA 003 T", row);

  // park board
  const board = await rpc<RpcResult>("kc_agent_board", { p_token: al.token, p_rows: [{ pattern: PATTERN, waiting: 3, nextIn: 5 }] });
  check("agent updates the park board", board.ok === true && board.saved === 1, board);
  const pb = await rpc<{ board: { pattern: string; waiting: number }[]; left: unknown[] }>("kc_park_board", { p_park: PARK });
  check("riders see the board and the bus that left", pb.board.some((b) => b.pattern === PATTERN && b.waiting === 3) && pb.left.length >= 1, pb);

  // agent home + adding a driver
  const home = await rpc<RpcResult>("kc_agent_home", { p_token: al.token });
  check("agent dashboard data", home.ok === true && (home.departures as unknown[]).length >= 1 && (home.plates as string[]).includes("RAA 003 T"), home);
  const added = await rpc<RpcResult>("kc_agent_add_driver", { p_token: al.token, p_name: "Driver added by test agent", p_phone: "0780000000" });
  check("agent signs up a driver", added.ok === true && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(String(added.code)), added);
  const notAgent = await rpc<RpcResult>("kc_agent_home", { p_token: dl.token });
  check("a driver cannot open the agent dashboard", notAgent.error === "not_agent", notAgent);

  // cancel
  const cancel = await rpc<RpcResult>("kc_agent_departure_cancel", { p_token: al.token, p_id: dep.id });
  check("agent can undo a departure", cancel.ok === true, cancel);
  const live2 = await rpc<{ v: unknown[][] }>("kc_live");
  check("an undone departure leaves the map", !live2.v.some((r) => r[0] === `dep-${dep.id}`));

  // admin views
  const list = await people("list");
  const listed = (list.people as { name: string; role: string; addedBy: string | null }[]) ?? [];
  check(
    "admin sees agents, drivers and who added whom",
    listed.some((p) => p.role === "agent" && p.name.startsWith("Test agent")) && listed.some((p) => p.addedBy === "Test agent (automated check)"),
    list,
  );
  const parks = await ops("parks");
  check("admin bus parks view", parks.ok === true && (parks.agents as { park: string }[]).some((a) => a.park === PARK), parks);
  const deps = await ops("departures");
  check("admin departures log", deps.ok === true && (deps.departures as { plate: string }[]).some((d) => d.plate === "RAA 003 T"), deps);
  const buses = await ops("buses");
  check("admin buses seen", buses.ok === true && (buses.buses as { plate: string }[]).some((b) => b.plate === "RAA 002 T"), buses);
  const settings = await ops("settings");
  check("admin settings", settings.ok === true && typeof settings.agentsAddDrivers === "boolean", settings);
  const wrong = await rpc<RpcResult>("kc_admin_people", { p_pass: "wrong", p_action: "list", p_args: {} });
  check("people list refuses a wrong passcode", wrong.error === "bad_passcode");
} finally {
  // disable the test people, then remove them and everything they recorded
  for (const id of ids) await rpc("kc_admin", { p_pass: pass, p_action: "set_conductor_active", p_args: { id, active: false } }).catch(() => {});
  const cleaned = await rpc<RpcResult>("kc_admin_cleanup_tests", { p_pass: pass });
  check("test people and their records removed", cleaned.ok === true, cleaned);
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll driver and agent checks passed.");
process.exitCode = failures ? 1 : 0;
