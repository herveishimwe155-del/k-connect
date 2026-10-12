// Browser check for the simple "Where to?" page (/go) on a phone: a rider on route 302 types where
// they're going and gets the stop to walk to, the bus to take, where it is now and when it comes,
// where to get off, the total time and the fare. A test agent records a 302 leaving Kimironko first,
// so there is a real (estimated) bus to show.
// Usage: MSYS_NO_PATHCONV=1 node scripts/e2e-go.ts http://localhost:3100 <screenshotDir>
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer, { type Page } from "puppeteer-core";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const [base = "http://localhost:3100", out = "shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const net: Network = JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8"));
// a stop about 2.5 km down route 302 from Kimironko: the bus that just left is still on its way there
const p302 = net.patterns.find((p) => p.id === "4227237")!;
const waitHere = net.stops[p302.stops[p302.dists.findIndex((d) => d > 2500)]];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const text = (p: Page) => p.evaluate(() => document.body.innerText);

// a test agent at Kimironko records a 302 → CBD leaving now
const agent = await rpc<RpcResult>("kc_admin_people", { p_pass: pass, p_action: "add", p_args: { role: "agent", name: "E2E go agent", operator: "TEST", park: "kimironko" } });
const login = await rpc<RpcResult>("kc_conductor_login", { p_code: agent.code });
const dep = await rpc<RpcResult>("kc_agent_departure", { p_token: login.token, p_pattern: "4227237", p_plate: "RAE 555 G", p_crowding: "some" });
check("a test bus leaves Kimironko", dep.ok === true, dep);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const errors: string[] = [];
try {
  const ctx = browser.defaultBrowserContext();
  await ctx.overridePermissions(base, ["geolocation"]);
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push((e as Error).message));
  await page.setViewport({ width: 360, height: 740, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  // standing a few steps from that stop
  await page.setGeolocation({ latitude: waitHere.lat + 0.0006, longitude: waitHere.lon + 0.0004 });
  await page.goto(`${base}/go`, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
  await page.waitForFunction(() => document.body.innerText.includes("Where are you going?"), { timeout: 60000 });
  const start = await text(page);
  check("the page asks where you're going, with bus parks to tap", start.includes("Where are you going?") && start.includes("Downtown (CBD)"), start.slice(0, 300));
  await page.screenshot({ path: join(out, "go-start.png") });

  await page.type('input[aria-label="Type a place, stop or bus park"]', "Downtown");
  await page.waitForFunction(() => [...document.querySelectorAll("li button")].some((b) => b.textContent?.includes("Downtown (CBD)")), { timeout: 15000 });
  await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("li button")].find((b) => b.textContent?.includes("Downtown (CBD)"))?.click());
  await page.waitForFunction(() => document.body.innerText.includes("Get off at"), { timeout: 60000 }).catch(() => {});
  // the live buses arrive a few seconds after the page: wait for the recorded 302
  await page.waitForFunction(() => document.body.innerText.includes("ESTIMATED"), { timeout: 30000 }).catch(() => {});
  const res = await text(page);
  check("it shows the stop to walk to", /Walk \d+ min to/.test(res) && res.includes("Walking directions"), res.slice(0, 500));
  check("and the bus to take", res.includes("Take bus") && /toward /.test(res), res.slice(0, 600));
  check("and where to get off", res.includes("Get off at") && /\d+ stops · about \d+ min/.test(res));
  check("with the total time, arrival and fare", /Best way\s+\d+ min/.test(res) && /Arrive about \d\d:\d\d/.test(res) && /RWF|Fare not confirmed/.test(res), res.slice(0, 300));
  check("the recorded 302 shows where it is and when it comes", /ESTIMATED/.test(res) && /~Comes in \d+ min|Arriving now/.test(res) && /(Now near|Waiting at) /.test(res), res.slice(0, 900));
  await page.screenshot({ path: join(out, "go-result.png"), fullPage: true });

  // change where you start from
  await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("From") && b.textContent?.includes("Change"))?.click());
  await page.waitForFunction(() => document.body.innerText.includes("Where are you now?"), { timeout: 15000 });
  await page.type('input[aria-label="Type a place, stop or bus park"]', "Nyabugogo");
  await page.waitForFunction(() => [...document.querySelectorAll("li button")].some((b) => b.textContent?.includes("Nyabugogo")), { timeout: 15000 });
  await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("li button")].find((b) => b.textContent?.includes("Nyabugogo"))?.click());
  await page.waitForFunction(() => document.body.innerText.includes("Get off at"), { timeout: 30000 }).catch(() => {});
  const res2 = await text(page);
  check("you can start from somewhere else", res2.includes("Nyabugogo") && res2.includes("Take bus"), res2.slice(0, 400));

  // the map's search on a phone leads here too
  await page.goto(`${base}/map`, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent?.includes("Where to?")), { timeout: 60000 });
  await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("Where to?"))?.click());
  await page.waitForSelector("input", { timeout: 15000 });
  await page.keyboard.type("Remera");
  await sleep(800);
  await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.trim().startsWith("Remera"))?.click());
  await page.waitForFunction(() => location.pathname === "/go", { timeout: 15000 }).catch(() => {});
  check("on a phone, the map's \"Where to?\" opens the simple page", await page.evaluate(() => location.pathname === "/go" && location.search.includes("toName=Remera")), await page.evaluate(() => location.href));
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  await rpc("kc_admin", { p_pass: pass, p_action: "set_conductor_active", p_args: { id: agent.id, active: false } });
  await rpc("kc_admin_cleanup_tests", { p_pass: pass });
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll simple-page checks passed.");
process.exitCode = failures ? 1 : 0;
