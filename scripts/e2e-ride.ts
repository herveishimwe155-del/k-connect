// Browser check of "I'm on this bus": a rider on route 302 starts sharing from the route page,
// another phone sees the bus as LIVE, then the rider stops sharing.
// Usage: node scripts/e2e-ride.ts http://localhost:3100 <screenshotDir>
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import { cumulative, decodePolyline, pointAt } from "../src/core/geo.ts";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc } from "../src/lib/api.ts";

const [base = "http://localhost:3100", out = "shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const net: Network = JSON.parse(readFileSync(join(import.meta.dirname, "..", "public", "data", "network.json"), "utf8"));
const pattern = net.patterns.find((p) => p.id === "8115381")!; // 302 CBD → Kimironko
const line = decodePolyline(pattern.shape);
const [lon, lat] = pointAt(line, cumulative(line), 3000).pos;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pass = readFileSync(join(import.meta.dirname, "..", ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const trips: string[] = [];
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars"],
});
try {
  await browser.defaultBrowserContext().overridePermissions(base, ["geolocation"]);
  const phone = async () => {
    const p = await browser.newPage();
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    await p.setGeolocation({ latitude: lat, longitude: lon, accuracy: 10 });
    return p;
  };
  const rider = await phone();
  await rider.goto(`${base}/route/302?dir=${pattern.id}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await rider.waitForFunction(() => document.body.innerText.includes("I'm on a 302 bus"), { timeout: 60000 });
  await rider.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("I'm on a 302 bus"))?.click());
  await rider.waitForFunction(() => document.body.innerText.includes("Stop sharing"), { timeout: 30000 }).catch(() => {});
  const text = await rider.evaluate(() => document.body.innerText);
  check("rider sees the sharing banner", text.includes("Stop sharing") && text.includes("→ Kimironko"), text.slice(0, 400));
  check("rider gets a thank-you", text.includes("People waiting for this bus can now see it"));
  await rider.screenshot({ path: join(out, "ride-sharing.png") });
  const tripId = await rider.evaluate(() => JSON.parse(localStorage.getItem("k-connect-settings") ?? "{}")?.state?.ride?.tripId as string | undefined);
  if (tripId) trips.push(tripId);

  const other = await phone();
  await other.goto(`${base}/route/302?dir=${pattern.id}`, { waitUntil: "domcontentloaded", timeout: 120000 });
  await other.waitForFunction(() => /1 live/.test(document.body.innerText), { timeout: 30000 }).catch(() => {});
  const o = await other.evaluate(() => document.body.innerText);
  check("another phone sees 1 live bus", /1 live/.test(o), o.slice(0, 200));
  check("route page lists the live bus", /302 LIVE/.test(o), o.slice(0, 900));
  await other.screenshot({ path: join(out, "ride-seen-by-others.png") });

  await rider.bringToFront();
  await rider.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Stop sharing")?.click());
  await sleep(2000);
  check("banner disappears after stopping", !(await rider.evaluate(() => document.body.innerText)).includes("Stop sharing"));
  await other.bringToFront();
  await other.waitForFunction(() => /0 live/.test(document.body.innerText), { timeout: 20000 }).catch(() => {});
  check("the bus leaves the other phone's map", /0 live/.test(await other.evaluate(() => document.body.innerText)));
} finally {
  await browser.close();
  // remove the test's own trip so it never counts as real use in the control centre
  if (trips.length) await rpc("kc_admin_cleanup_tests", { p_pass: pass, p_trips: trips }).catch(() => {});
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll ride end-to-end checks passed.");
process.exitCode = failures ? 1 : 0;
