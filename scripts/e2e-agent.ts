// Browser end-to-end check for bus park agents: a test agent at Kimironko records a 302 leaving,
// riders see it as an ESTIMATED bus with minutes, the agent updates the park board, and riders see it.
// Usage: MSYS_NO_PATHCONV=1 node scripts/e2e-agent.ts http://localhost:3100 <screenshotDir>
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const [base = "http://localhost:3100", out = "shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const net: Network = JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8"));
const pattern = net.patterns.find((p) => p.id === "4227237")!; // 302 Kimironko → CBD
const stopId = net.stops[pattern.stops[pattern.dists.findIndex((d) => d > 2500)]].id;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const click = (p: import("puppeteer-core").Page, text: string) =>
  p.evaluate((t) => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(t))?.click(), text);

const agent = await rpc<RpcResult>("kc_admin_people", { p_pass: pass, p_action: "add", p_args: { role: "agent", name: "E2E agent", operator: "TEST", park: "kimironko" } });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars"],
});
try {
  // ---- agent's phone ----
  const ag = await browser.newPage();
  await ag.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ag.goto(`${base}/agent`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await ag.waitForSelector('input[placeholder="XXXX-XXXX"]', { timeout: 30000 });
  await ag.type('input[placeholder="XXXX-XXXX"]', String(agent.code));
  await click(ag, "Sign in");
  await ag.waitForFunction(() => document.body.innerText.includes("Which bus is leaving?"), { timeout: 20000 }).catch(() => {});
  const home = await ag.evaluate(() => document.body.innerText);
  check("agent signed in at Kimironko", home.includes("Hello E2E agent") && home.includes("Kimironko"), home.slice(0, 300));
  await click(ag, "→ CBD");
  await ag.type("input[maxlength='20']", "RAE 777 T");
  await click(ag, "Few seats");
  await click(ag, "Bus left now");
  await ag.waitForFunction(() => document.body.innerText.includes("Riders can see it now") && document.body.innerText.includes("RAE 777 T"), { timeout: 15000 }).catch(() => {});
  const after = await ag.evaluate(() => document.body.innerText);
  check("agent records the departure", after.includes("Riders can see it now") && after.includes("RAE 777 T"), after.slice(0, 600));
  await ag.screenshot({ path: join(out, "agent-departure.png") });

  // park board: 2 buses waiting on 302, next in 10 min
  await click(ag, "Park board");
  await sleep(800);
  await ag.evaluate(() => {
    const row = [...document.querySelectorAll("li")].find((li) => li.textContent?.includes("→ CBD"));
    const plus = [...(row?.querySelectorAll("button") ?? [])].find((b) => b.getAttribute("aria-label") === "+");
    plus?.click();
    plus?.click();
    [...(row?.querySelectorAll("button") ?? [])].find((b) => b.textContent === "10 min")?.click();
  });
  await click(ag, "Save the board");
  await ag.waitForFunction(() => document.body.innerText.includes("Board saved"), { timeout: 15000 }).catch(() => {});
  check("agent saves the park board", (await ag.evaluate(() => document.body.innerText)).includes("Board saved"));
  await ag.screenshot({ path: join(out, "agent-board.png") });

  // ---- rider ----
  const rider = await browser.newPage();
  const riderErrors: string[] = [];
  rider.on("pageerror", (e) => riderErrors.push((e as Error).message));
  await rider.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await rider.goto(`${base}/stop/${stopId}`, { waitUntil: "load", timeout: 90000 });
  // the preview banner itself says "ESTIMATED", so wait for the bus row and the status bar count
  await rider
    .waitForFunction(() => /~\d+ min|~Due/.test(document.body.innerText) && /\d+ estimated/.test(document.body.innerText), { timeout: 90000 })
    .catch(() => {});
  const stop = await rider.evaluate(() => document.body.innerText);
  check("rider sees the bus as ESTIMATED with minutes", stop.includes("ESTIMATED") && /~\d+ min|~Due/.test(stop), stop.slice(0, 700));
  check("status bar counts it", /1 estimated/.test(stop), stop.slice(0, 200));
  if (riderErrors.length) console.log("rider page errors:", riderErrors.slice(0, 5).join(" | "));
  await rider.screenshot({ path: join(out, "rider-estimated.png") });
  await rider.goto(`${base}/park/kimironko`, { waitUntil: "load", timeout: 90000 });
  await rider.waitForFunction(() => /from the bus park agent/i.test(document.body.innerText), { timeout: 90000 }).catch(() => {});
  const park = await rider.evaluate(() => document.body.innerText);
  check("bus park page shows the agent's board", /from the bus park agent/i.test(park) && park.includes("2 waiting") && /next leaves in ~\d+ min/.test(park), park.slice(0, 900));
  check("bus park page lists the bus that left", park.includes("Left in the last hour") && park.includes("RAE 777 T"));
  await rider.screenshot({ path: join(out, "rider-park-board.png") });

  // undo
  await ag.bringToFront();
  await click(ag, "Departures");
  await sleep(600);
  await click(ag, "Undo");
  await sleep(2500);
  check("agent can undo", (await ag.evaluate(() => document.body.innerText)).includes("undone"));
} finally {
  await browser.close();
  await rpc("kc_admin", { p_pass: pass, p_action: "set_conductor_active", p_args: { id: agent.id, active: false } });
  await rpc("kc_admin_cleanup_tests", { p_pass: pass }); // removes the test agent, its departure and board
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll agent end-to-end checks passed.");
process.exitCode = failures ? 1 : 0;
