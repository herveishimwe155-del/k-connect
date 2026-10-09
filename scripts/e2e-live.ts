// Browser end-to-end check: a test driver drives route 302 (simulated GPS, localhost only)
// and a rider's stop page shows the bus as LIVE with minutes.
// Usage: node scripts/e2e-live.ts http://localhost:3100 <screenshotDir>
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
const k = pattern.dists.findIndex((d) => d > 4000);
const stopId = net.stops[pattern.stops[k]].id;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};

const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin", { p_pass: pass, p_action: action, p_args: args });
const added = await admin("add_conductor", { name: "E2E driver", operator: "TEST" });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars"],
});
try {
  // ---- driver's phone ----
  const cond = await browser.newPage();
  await cond.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await cond.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await cond.goto(`${base}/driver?replay=1&from=1500`, { waitUntil: "networkidle2" });
  await cond.waitForSelector('input[placeholder="XXXX-XXXX"]', { timeout: 30000 });
  await cond.type('input[placeholder="XXXX-XXXX"]', String(added.code));
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Sign in")?.click());
  await cond.waitForSelector("select", { timeout: 15000 });
  await cond.waitForFunction(() => document.body.innerText.includes("Hello E2E driver"), { timeout: 15000 }).catch(() => {});
  check("driver signed in", (await cond.evaluate(() => document.body.innerText)).includes("Hello E2E driver"));
  await cond.select("select", "302");
  await sleep(500);
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Kimironko → CBD"))?.click());
  await cond.type("input[maxlength='20']", "RAE 302 T");
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Start trip")?.click());
  await sleep(12000);
  await sleep(4000);
  const condText = await cond.evaluate(() => document.body.innerText);
  check("driver screen shows it is sharing, hands-free", condText.includes("Sharing your bus's position") && condText.includes("Last sent") && condText.includes("Never touch the phone while driving"), condText.slice(0, 400));
  await cond.screenshot({ path: join(out, "conductor-trip.png") });

  // ---- rider ----
  const rider = await browser.newPage();
  await rider.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await rider.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await rider.goto(`${base}/stop/${stopId}`, { waitUntil: "networkidle2" });
  await sleep(9000);
  const riderText = await rider.evaluate(() => document.body.innerText);
  check("rider sees 1 live bus in the status bar", /1 live/.test(riderText), riderText.slice(0, 200));
  check("stop board shows 302 with LIVE minutes", /LIVE/.test(riderText) && /\d+ min|Due/.test(riderText), riderText.slice(0, 600));
  await rider.screenshot({ path: join(out, "rider-stop-live.png") });

  // tap the live row → bus page
  await rider.evaluate(() => (document.querySelector('a[href^="/bus/"]') as HTMLAnchorElement | null)?.click());
  await rider.waitForFunction(() => document.body.innerText.includes("Next stops"), { timeout: 60000 }).catch(() => {});
  await sleep(2000);
  const busText = await rider.evaluate(() => document.body.innerText);
  check("bus page shows it is shared by the driver", busText.includes("Position shared by the driver"), busText.slice(0, 400));
  await rider.screenshot({ path: join(out, "rider-bus-live.png") });

  // ---- end trip ----
  cond.on("dialog", (d) => d.accept());
  await cond.bringToFront();
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "End trip")?.click());
  await cond.waitForFunction(() => document.body.innerText.includes("Trip ended"), { timeout: 15000 }).catch(() => {});
  check("driver sees trip ended", (await cond.evaluate(() => document.body.innerText)).includes("Trip ended"));
} finally {
  await browser.close();
  await admin("set_conductor_active", { id: added.id, active: false });
  await rpc("kc_admin_cleanup_tests", { p_pass: pass }); // keep test trips out of the owner's statistics
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll live end-to-end checks passed.");
process.exitCode = failures ? 1 : 0;
