// Database checks for seat booking: the owner opens route 302 for booking, a rider books and pays
// (test mode), seats run out, the price is RURA's fare for the distance, a bus park agent checks and uses
// the ticket, a used ticket can't be used twice, a rider cancels, and bad requests are refused.
// Usage: node scripts/test-booking.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { rideFare } from "../src/core/fares.ts";
import { indexNetwork } from "../src/core/network.ts";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";
import type { Ticket } from "../src/lib/tickets.ts";

const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const ix = indexNetwork(JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8")) as Network);
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
type Booked = RpcResult & { secret?: string; ticket?: Ticket };
const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin_bookings", { p_pass: pass, p_action: action, p_args: args });
const PATTERN = "4227237"; // 302 Kimironko → CBD
const PHONE = "0789999999"; // the test phone: clean-up removes its tickets
const HALF = 30 * 60 * 1000;
const tomorrow7 = () => {
  const day = new Date(Date.now() + 2 * 3600_000 + 86400_000).toISOString().slice(0, 10);
  return { day, at: new Date(`${day}T07:00:00+02:00`).toISOString() };
};
const g = ix.patterns.get(PATTERN)!;
const ids: string[] = [];

try {
  // closed until the owner opens it
  const shut = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 0, toK: 5, window: tomorrow7().at, phone: PHONE, pay: "momo" } });
  check("a route that isn't open can't be booked", shut.ok === false && shut.error === "not_bookable", shut);

  const open = await admin("set_route", { ref: "302", seats: 2, enabled: true, operator: "TEST" });
  check("the owner opens route 302 with 2 seats per half hour", open.ok === true, open);
  const bookable = await rpc<string[]>("kc_bookable");
  check("riders' phones see that 302 takes bookings", bookable.includes("302"), bookable);
  const { day, at } = tomorrow7();
  const opts = await rpc<{ ok: boolean; bookable: boolean; testMode: boolean; windows: Record<string, number> }>("kc_booking_options", { p_pattern: PATTERN, p_day: day });
  check("tomorrow 07:00 shows 2 free seats", opts.bookable && opts.windows["07:00"] === 2 && Object.keys(opts.windows).length === 36, opts.windows);
  check("payments say they are in test mode", opts.testMode === true);

  // refused requests
  const badPhone = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 0, toK: 5, window: at, phone: "12345", pay: "momo" } });
  check("a wrong phone number is refused", badPhone.error === "bad_phone", badPhone);
  const badTime = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 0, toK: 5, window: new Date(Date.parse(at) + 600000).toISOString(), phone: PHONE, pay: "momo" } });
  check("a time that isn't a half hour is refused", badTime.error === "bad_time", badTime);
  const night = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 0, toK: 5, window: `${day}T23:30:00+02:00`, phone: PHONE, pay: "momo" } });
  check("a time when buses don't run is refused", night.error === "bad_time", night);
  const backwards = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 5, toK: 2, window: at, phone: PHONE, pay: "momo" } });
  check("a ride backwards along the route is refused", backwards.error === "bad_trip", backwards);

  // book until full
  const a = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 0, toK: 9, window: at, phone: PHONE, pay: "momo", lang: "rw" } });
  check("a rider books a seat and gets a paid TEST ticket", a.ok === true && a.ticket?.status === "paid" && a.ticket.payMode === "test" && a.secret?.length === 64, a);
  check("the price is RURA's fare for that distance (same as the app shows)", a.ticket?.price === rideFare(g, 0, 9), { server: a.ticket?.price, app: rideFare(g, 0, 9) });
  check("only the last 3 digits of the phone are kept", a.ticket?.phoneTail === "999");
  const b = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 2, toK: 6, window: at, phone: "+250 789 999 999", pay: "airtel" } });
  check("a second seat is booked (number written the international way)", b.ok === true, b);
  const c = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 0, toK: 3, window: at, phone: PHONE, pay: "momo" } });
  check("the third rider is told the bus is full", c.ok === false && c.error === "full", c);
  const left = await rpc<{ windows: Record<string, number> }>("kc_booking_options", { p_pattern: PATTERN, p_day: day });
  check("07:00 now shows 0 free seats", left.windows["07:00"] === 0, left.windows["07:00"]);

  // the rider's own ticket
  const mine = await rpc<RpcResult & { ticket?: Ticket }>("kc_ticket", { p_code: a.ticket!.code, p_secret: a.secret });
  check("the rider's phone opens its ticket", mine.ok === true && mine.ticket?.code === a.ticket!.code, mine);
  const guess = await rpc<RpcResult>("kc_ticket", { p_code: a.ticket!.code, p_secret: "0".repeat(64) });
  check("a ticket can't be opened without its secret", guess.ok === false, guess);

  // a bus park agent checks tickets
  const agent = await rpc<RpcResult>("kc_admin_people", { p_pass: pass, p_action: "add", p_args: { role: "agent", name: "Test agent (booking check)", operator: "TEST", park: "kimironko" } });
  ids.push(String(agent.id));
  const login = await rpc<RpcResult>("kc_conductor_login", { p_code: String(agent.code).replace("-", "") });
  const token = String(login.token);
  const noToken = await rpc<RpcResult>("kc_staff_ticket", { p_token: "nope", p_code: a.ticket!.code, p_secret: null, p_use: false });
  check("only signed-in staff can check tickets", noToken.error === "signed_out", noToken);
  const look = await rpc<RpcResult & { ticket?: Ticket }>("kc_staff_ticket", { p_token: token, p_code: `${a.ticket!.code.slice(0, 4)}-${a.ticket!.code.slice(4)}`, p_secret: null, p_use: false });
  check("an agent finds a ticket by its typed code", look.ok === true && look.ticket?.status === "paid", look);
  const early = await rpc<RpcResult>("kc_staff_ticket", { p_token: token, p_code: a.ticket!.code, p_secret: a.secret, p_use: true });
  check("tomorrow's ticket can't be used today", early.ok === false && early.error === "wrong_time", early);
  const fakeQr = await rpc<RpcResult>("kc_staff_ticket", { p_token: token, p_code: a.ticket!.code, p_secret: "f".repeat(64), p_use: false });
  check("a QR code with a forged secret is refused", fakeQr.ok === false && fakeQr.error === "not_found", fakeQr);

  // a ticket for the current half hour (only while buses run, 05:00–22:30 Kigali time)
  const nowWindow = Math.floor(Date.now() / HALF) * HALF;
  const kigaliHour = new Date(nowWindow + 2 * 3600_000).getUTCHours() + new Date(nowWindow).getUTCMinutes() / 60;
  if (kigaliHour >= 5 && kigaliHour <= 22.5) {
    const now = await rpc<Booked>("kc_book", { p: { pattern: PATTERN, fromK: 1, toK: 4, window: new Date(nowWindow).toISOString(), phone: PHONE, pay: "momo" } });
    check("a rider books a seat for the bus coming now", now.ok === true, now);
    const use = await rpc<RpcResult & { ticket?: Ticket }>("kc_staff_ticket", { p_token: token, p_code: now.ticket!.code, p_secret: now.secret, p_use: true });
    check("the agent scans it and lets the rider on", use.ok === true && use.ticket?.status === "used", use);
    const again = await rpc<RpcResult & { ticket?: Ticket }>("kc_staff_ticket", { p_token: token, p_code: now.ticket!.code, p_secret: now.secret, p_use: true });
    check("the same ticket can't be used twice", again.ok === false && again.error === "not_valid" && again.ticket?.status === "used", again);
    const late = await rpc<RpcResult>("kc_ticket_cancel", { p_code: now.ticket!.code, p_secret: now.secret });
    check("a used ticket can't be cancelled", late.ok === false, late);
  } else console.log("SKIP  using a ticket now (buses don't run at this hour)");

  // cancel and get the seat back
  const cancel = await rpc<RpcResult & { refund?: boolean }>("kc_ticket_cancel", { p_code: b.ticket!.code, p_secret: b.secret });
  check("a rider cancels the day before and is refunded", cancel.ok === true && cancel.refund === true, cancel);
  const again = await rpc<{ windows: Record<string, number> }>("kc_booking_options", { p_pattern: PATTERN, p_day: day });
  check("the cancelled seat is free again", again.windows["07:00"] === 1, again.windows["07:00"]);

  // the owner's view
  const list = await admin("list");
  check("the control centre lists the tickets", list.ok === true && (list.tickets as Ticket[]).some((x) => x.code === a.ticket!.code), list.ok);
  const found = await admin("find", { q: "999" });
  check("the owner finds a caller's tickets by the last 3 digits", (found.tickets as Ticket[]).length >= 2, found);
  const refund = await admin("refund", { code: a.ticket!.code });
  check("the owner can refund a ticket", refund.ok === true, refund);
  const wrong = await rpc<RpcResult>("kc_admin_bookings", { p_pass: "wrong", p_action: "list", p_args: {} });
  check("bookings need the owner's passcode", wrong.error === "bad_passcode");
} finally {
  for (const id of ids) await rpc("kc_admin", { p_pass: pass, p_action: "set_conductor_active", p_args: { id, active: false } }).catch(() => {});
  const cleaned = await rpc<RpcResult>("kc_admin_cleanup_tests", { p_pass: pass });
  const after = await rpc<string[]>("kc_bookable");
  check("test tickets, the test agent and the test route are removed", cleaned.ok === true && !after.includes("302"), { cleaned, after });
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll booking checks passed.");
process.exitCode = failures ? 1 : 0;
