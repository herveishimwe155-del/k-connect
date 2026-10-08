// Phone-sized screenshots of the running app with headless Chrome (for checking the UI).
// Usage: node scripts/shoot.ts <baseUrl> <outDir> [path ...]   e.g. node scripts/shoot.ts http://localhost:3100 shots /map /park/nyabugogo
// Env: VIEW=desktop (1280×800 instead of a phone), FULL=1 (whole page, for website pages), SCHEME=dark
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";

const [base = "http://localhost:3100", out = "shots", ...paths] = process.argv.slice(2);
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", "--lang=en-US"],
});
const ctx = browser.defaultBrowserContext();
await ctx.overridePermissions(base, ["geolocation", "notifications"]);
const page = await browser.newPage();
if (process.env.GEO) {
  const [latitude, longitude] = process.env.GEO.split(",").map(Number);
  await page.setGeolocation({ latitude, longitude, accuracy: 20 });
}
if (process.env.LOCALE || process.env.STATE) {
  // STATE: extra saved settings as JSON, e.g. {"view3d":true,"mapStyle":"satellite"}
  const state = { locale: process.env.LOCALE ?? "en", demoMode: "map", theme: "auto", ...JSON.parse(process.env.STATE ?? "{}") };
  await page.evaluateOnNewDocument((st) => localStorage.setItem("k-connect-settings", JSON.stringify({ state: st, version: 0 })), state);
}
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: process.env.SCHEME ?? "light" }]);
if (process.env.VIEW === "desktop") await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 });
else await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
// website pages have no map
const SITE = new Set(["/", "/conductors", "/partners", "/privacy", "/terms"]);
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${(e as Error).message}`));
page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text()}`));

for (const p of paths.length ? paths : ["/map"]) {
  const [path, actions] = p.split("#");
  await page.goto(base + path, { waitUntil: "networkidle2", timeout: 60000 });
  // wait for the map to finish loading tiles
  if (!SITE.has(path)) await page
    .waitForFunction(() => {
      const m = (window as unknown as { __kmap?: { loaded(): boolean } }).__kmap;
      return m && m.loaded();
    }, { timeout: 30000 })
    .catch(() => errors.push(`map not loaded on ${path}`));
  await new Promise((r) => setTimeout(r, 2500));
  // optional actions: "#click=text" clicks the first button/link containing text
  for (const a of (actions ?? "").split("&").filter(Boolean)) {
    const [k, v] = a.split("=");
    if (k === "scroll") {
      // scroll the bottom sheet (the last scrollable panel) by v pixels, or to the end
      await page.evaluate((px) => {
        const els = [...document.querySelectorAll("div")].filter((d) => getComputedStyle(d).overflowY === "auto" && d.scrollHeight > d.clientHeight);
        const el = els[els.length - 1];
        if (el) el.scrollTop = px === "end" ? el.scrollHeight : Number(px);
      }, v);
      await new Promise((r) => setTimeout(r, 800));
    } else if (k === "aria") {
      // click the first control whose aria-label contains v (icon-only buttons)
      await page.evaluate((txt) => {
        const el = [...document.querySelectorAll("[aria-label]")].find((e) => e.getAttribute("aria-label")?.includes(decodeURIComponent(txt)));
        (el as HTMLElement | undefined)?.click();
      }, v);
      await new Promise((r) => setTimeout(r, 1200));
    } else if (k === "wait") {
      await new Promise((r) => setTimeout(r, Number(v) * 1000));
    } else if (k === "click") {
      await page.evaluate((txt) => {
        const el = [...document.querySelectorAll("button, a")].find((e) => e.textContent?.includes(decodeURIComponent(txt)));
        (el as HTMLElement | undefined)?.click();
      }, v);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  const name = (path === "/map" ? "home" : path === "/" ? "site" : path.replace(/[^\w]+/g, "_").replace(/^_/, "")) + (actions ? "_" + actions.replace(/[^\w]+/g, "_") : "");
  if (process.env.FULL === "1") {
    // scroll through once so lazy images load, then back to the top
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      window.scrollTo(0, 0);
    });
    await new Promise((r) => setTimeout(r, 1500));
  }
  await page.screenshot({ path: join(out, `${name}.png`), fullPage: process.env.FULL === "1" });
  console.log(`saved ${name}.png`);
}
if (errors.length) console.log(errors.join("\n"));
await browser.close();
