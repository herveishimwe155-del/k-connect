// Database checks for rider reports and the owner's weekly summary.
// Usage: node scripts/test-reports.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin_reports", { p_pass: pass, p_action: action, p_args: args });
const NOTE = `E2E report ${Date.now()}`;
const made: number[] = [];

try {
  const bad = await rpc<RpcResult>("kc_report", { p: { kind: "nonsense", stop: "n1" } });
  check("an unknown kind of problem is refused", bad.ok === false && bad.error === "bad_kind", bad);
  const empty = await rpc<RpcResult>("kc_report", { p: { kind: "late" } });
  check("a report must say what it is about", empty.ok === false && empty.error === "missing", empty);

  const r1 = await rpc<RpcResult>("kc_report", { p: { kind: "no_show", stop: "n5426132144", pattern: "4227237", note: NOTE, locale: "en" } });
  check("a rider can report a bus that didn't come", r1.ok === true, r1);
  const r2 = await rpc<RpcResult>("kc_report", { p: { kind: "board_wrong", park: "kimironko", note: NOTE } });
  check("a rider can report a wrong bus park board", r2.ok === true, r2);

  // one wrong try only: every admin function shares the same 8-tries lock (per connection)
  const wrong = await rpc<RpcResult>("kc_admin_reports", { p_pass: "wrong", p_action: "list" });
  check("reports need the owner's passcode", wrong.ok === false && wrong.error === "bad_passcode", wrong);
  const list = await admin("list");
  const mine = ((list.reports as { id: number; note: string | null; kind: string; stop: string | null; park: string | null; done: boolean }[]) ?? []).filter((r) => r.note === NOTE);
  made.push(...mine.map((r) => r.id));
  check("the owner sees both reports", mine.length === 2, mine);
  check("with what they are about", mine.some((r) => r.kind === "no_show" && r.stop === "n5426132144") && mine.some((r) => r.kind === "board_wrong" && r.park === "kimironko"), mine);

  await admin("done", { id: made[0] });
  const after = await admin("list");
  check("a report can be marked handled", ((after.reports as { id: number; done: boolean }[]) ?? []).find((r) => r.id === made[0])?.done === true);

  const week = await rpc<RpcResult>("kc_admin_week", { p_pass: pass });
  const tw = week.thisWeek as Record<string, unknown> | undefined;
  check("the weekly summary opens with the passcode", week.ok === true && !!tw && !!week.lastWeek, week);
  check("and counts this week's reports", Number(tw?.reports) >= 2 && Number((tw?.reportKinds as Record<string, number>)?.no_show) >= 1, tw);
  const sms = await rpc<RpcResult>("kc_admin_sms", { p_pass: pass, p_action: "status" });
  check("the SMS numbers open with the passcode", sms.ok === true && typeof (sms.today as { received: number })?.received === "number" && Number(sms.cap) >= 10, sms);
  const capBefore = Number(sms.cap);
  const capSet = await rpc<RpcResult>("kc_admin_sms", { p_pass: pass, p_action: "set_cap", p_args: { cap: 99999 } });
  check("the SMS daily cap is kept within safe limits", capSet.ok === true && capSet.cap === 5000, capSet);
  await rpc("kc_admin_sms", { p_pass: pass, p_action: "set_cap", p_args: { cap: capBefore } });
} finally {
  for (const id of made) await admin("delete", { id });
  await rpc("kc_admin_cleanup_tests", { p_pass: pass }); // also forgets the deliberate wrong-passcode try
  const left = await admin("list");
  check("test reports are cleaned up", !((left.reports as { note: string | null }[]) ?? []).some((r) => r.note === NOTE));
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll report and weekly summary checks passed.");
process.exitCode = failures ? 1 : 0;
