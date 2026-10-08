// Desktop check of the map hover cards (bus park, bus on the road) and the planned-journey line.
// Usage: MSYS_NO_PATHCONV=1 node scripts/e2e-hover.ts http://localhost:3100 <outDir>
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import puppeteer, { type Page } from "puppeteer-core";

const [base = "http://localhost:3100", out = "shots"] = process.argv.slice(2);
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
mkdirSync(out, { recursive: true });

type Win = { __kmap: import("maplibre-gl").Map };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failed++;
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", "--lang=en-US"],
});
const page = await browser.newPage();
await page.evaluateOnNewDocument(() =>
  localStorage.setItem("k-connect-settings", JSON.stringify({ state: { locale: "en", demoMode: "map", demoModeChosen: true, theme: "light", view3d: false, lookChosen: true }, version: 1 })),
);
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${(e as Error).message}`));

async function mapReady(p: Page) {
  // our layers are installed and the map has drawn at least once (buses update every 100 ms, so it is rarely "idle")
  await p.waitForFunction(() => !!(window as unknown as Win).__kmap?.getLayer("bus-pill"), { timeout: 60000 });
  await wait(4000);
}
/** move the camera and give tiles time to arrive */
async function settle(fn: string) {
  await page.evaluate(fn);
  await wait(3500);
}
const popupText = () => page.evaluate(() => document.querySelector(".kc-pop")?.textContent ?? null);

// 1. bus park: Nyabugogo, close up
await page.goto(base + "/map", { waitUntil: "networkidle2", timeout: 60000 });
await mapReady(page);
await settle("window.__kmap.jumpTo({ center: [30.0447, -1.9393], zoom: 15.2 })");
const parkAt = await page.evaluate(() => {
  const m = (window as unknown as Win).__kmap;
  const f = m.queryRenderedFeatures({ layers: ["parks"] }).find((x) => String(x.properties.name).toLowerCase().includes("nyabugogo"));
  if (!f) return null;
  const pt = m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
  const r = m.getCanvas().getBoundingClientRect();
  return { x: r.left + pt.x, y: r.top + pt.y };
});
check(!!parkAt, "Nyabugogo bus park is on the map");
if (parkAt) {
  await page.mouse.move(parkAt.x - 40, parkAt.y - 40);
  await page.mouse.move(parkAt.x, parkAt.y, { steps: 4 });
  await wait(1200);
  const txt = await popupText();
  console.log("     park card:", txt);
  check(!!txt && /Nyabugogo/i.test(txt) && /(Buses in the park now: \d+|No buses in the park)/.test(txt), "hovering the park shows its buses");
  await page.screenshot({ path: join(out, "hover-park.png") });
  await page.mouse.move(20, 400, { steps: 3 });
  await wait(400);
  check((await popupText()) === null, "card disappears when the mouse leaves");
}

// 2. a bus on the road (not inside a park)
await settle("window.__kmap.jumpTo({ center: [30.0815, -1.9535], zoom: 14 })");
// the map redraws buses every 100 ms; give a slow (software-rendered) map a few tries
const findBuses = () => page.evaluate(() => {
  const m = (window as unknown as Win).__kmap;
  const parks = m.queryRenderedFeatures({ layers: ["parks"] }).map((p) => m.project((p.geometry as GeoJSON.Point).coordinates as [number, number]));
  const c = m.getCanvas();
  const buses = m
    .queryRenderedFeatures({ layers: ["bus-pill"] })
    .map((b) => ({ id: String(b.properties.id), pt: m.project((b.geometry as GeoJSON.Point).coordinates as [number, number]) }))
    .filter((b) => b.pt.x > 200 && b.pt.x < c.clientWidth - 200 && b.pt.y > 150 && b.pt.y < c.clientHeight - 150)
    .filter((b) => parks.every((p) => Math.hypot(p.x - b.pt.x, p.y - b.pt.y) > 80));
  const r = c.getBoundingClientRect();
  // only buses the mouse can actually reach (not under the side panel or a button)
  buses.splice(0, buses.length, ...buses.filter((b) => document.elementFromPoint(r.left + b.pt.x, r.top + b.pt.y) === c));
  return buses.slice(0, 4).map((b) => ({ id: b.id, x: r.left + b.pt.x, y: r.top + b.pt.y }));
});
let busAt = await findBuses();
for (let i = 0; i < 5 && !busAt.length; i++) {
  await wait(1500);
  busAt = await findBuses();
}
check(!!busAt?.length, "buses on the road are visible");
let minutesSeen = false;
for (const [i, { id }] of (busAt ?? []).entries()) {
  await page.mouse.move(20, 400);
  await wait(300);
  // buses move: find this one again right before pointing at it
  const b = await page.evaluate((busId) => {
    const m = (window as unknown as Win).__kmap;
    const f = m.queryRenderedFeatures({ layers: ["bus-pill"] }).find((x) => String(x.properties.id) === busId);
    if (!f) return null;
    const pt = m.project((f.geometry as GeoJSON.Point).coordinates as [number, number]);
    const r = m.getCanvas().getBoundingClientRect();
    const x = r.left + pt.x;
    const y = r.top + pt.y;
    return document.elementFromPoint(x, y) === m.getCanvas() ? { x, y } : null;
  }, id);
  if (!b) {
    console.log(`     bus ${i + 1} drove under the panel; skipped`);
    continue;
  }
  await page.mouse.move(b.x, b.y);
  await wait(1300);
  const txt = await popupText();
  console.log(`     bus card ${i + 1}:`, txt);
  check(!!txt && /from /.test(txt) && /(Next stop .+ in \d+ min|Arriving at|Next stop: |Waiting at|Arrived)/.test(txt), "hovering a bus shows where it is from and its next stop");
  // the card must not hide under the side panel
  // (the card ignores the mouse, so what is "under" its corners must be the map itself, not a panel)
  const clear = await page.evaluate(() => {
    const card = document.querySelector(".kc-pop .maplibregl-popup-content")?.getBoundingClientRect();
    const canvas = (window as unknown as Win).__kmap.getCanvas();
    if (!card) return true;
    const corners = [
      [card.left + 4, card.top + 4],
      [card.left + 4, card.bottom - 4],
      [card.right - 4, card.top + 4],
      [card.right - 4, card.bottom - 4],
    ];
    return corners.every(([x, y]) => document.elementFromPoint(x, y) === canvas);
  });
  check(clear, "the card is fully visible (not under the side panel)");
  if (txt && /in \d+ min/.test(txt) && !minutesSeen) {
    minutesSeen = true;
    await page.screenshot({ path: join(out, "hover-bus.png") });
  }
}
check(minutesSeen, "at least one bus card shows minutes to its next stop");

// 3. a planned journey: one bright line from start to destination
await page.goto(base + "/plan?from=-1.9497,30.1265&fromName=Kimironko&to=-1.9790,30.0420&toName=Nyamirambo", { waitUntil: "networkidle2", timeout: 60000 });
await mapReady(page);
await wait(2000);
const plan = await page.evaluate(() => {
  const m = (window as unknown as Win).__kmap;
  const lines = m.queryRenderedFeatures({ layers: ["plan-line", "plan-walk"] }).length;
  const glow = m.getPaintProperty("plan-glow", "line-color");
  return { lines, glow };
});
console.log("     plan:", JSON.stringify(plan));
check(plan.lines > 0 && plan.glow === "#ff2e93", "the planned journey is drawn in the bright colour");
await page.screenshot({ path: join(out, "plan-bright.png") });

if (errors.length) console.log(errors.join("\n"));
check(errors.length === 0, "no page errors");
await browser.close();
process.exit(failed ? 1 : 0);
