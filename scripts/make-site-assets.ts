// Pictures for the website (public/site/*) and the link preview image (src/app/opengraph-image.jpg).
//  - network.svg: the real route network, drawn from public/data/network.json
//  - phone/desktop screenshots of the running app, with a test conductor driving route 302
//    (simulated GPS, localhost only) so the stop board shows a genuine LIVE bus
// Usage: MSYS_NO_PATHCONV=1 node scripts/make-site-assets.ts http://localhost:3100
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { indexNetwork } from "../src/core/network.ts";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const base = process.argv[2] ?? "http://localhost:3100";
const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "public", "site");
mkdirSync(OUT, { recursive: true });
const net: Network = JSON.parse(readFileSync(join(ROOT, "public", "data", "network.json"), "utf8"));
const ix = indexNetwork(net);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Win = { __kmap: import("maplibre-gl").Map };

// ---------- 1. the network as an SVG ----------
{
  const lons = net.stops.map((s) => s.lon);
  const lats = net.stops.map((s) => s.lat);
  const [minLon, maxLon, minLat, maxLat] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const kx = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const W = 1200;
  const pad = 30;
  const scale = (W - 2 * pad) / ((maxLon - minLon) * kx);
  const H = Math.round((maxLat - minLat) * scale + 2 * pad);
  const xy = ([lon, lat]: [number, number]) => [pad + (lon - minLon) * kx * scale, pad + (maxLat - lat) * scale] as const;
  const paths = ix.patternList.map((g) => {
    let d = "";
    let last: readonly [number, number] | null = null;
    for (const p of g.line) {
      const q = xy(p);
      if (last && Math.hypot(q[0] - last[0], q[1] - last[1]) < 1.6) continue;
      d += `${d ? "L" : "M"}${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
      last = q;
    }
    return `<path d="${d}" stroke="${g.route.color}"/>`;
  });
  const parks = net.parks.map((p) => {
    const [x, y] = xy([p.lon, p.lat]);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><g fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.95">${paths.join("")}</g><g fill="#0072bb" stroke="#fff" stroke-width="2">${parks.join("")}</g></svg>`;
  writeFileSync(join(OUT, "network.svg"), svg);
  console.log(`network.svg ${(svg.length / 1024).toFixed(0)} KB`);
}

// ---------- 2. conductor instruction sheet ----------
copyFileSync(join(ROOT, "docs", "conductor-sheet", "K-connect-conductor-sheet.pdf"), join(OUT, "k-connect-conductor-sheet.pdf"));

const browser: Browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", "--lang=en-US", "--allow-file-access-from-files"],
});

async function webp(page: Page, name: string) {
  await page.screenshot({ path: join(OUT, name), type: "webp", quality: 82 });
  console.log(name);
}

{
  const page = await browser.newPage();
  const png = readFileSync(join(ROOT, "docs", "conductor-sheet", "K-connect-conductor-sheet.png")).toString("base64");
  await page.setViewport({ width: 1000, height: 1000 });
  await page.setContent(`<body style="margin:0"><img src="data:image/png;base64,${png}" style="width:1000px;display:block"></body>`);
  const h = await page.evaluate(() => document.querySelector("img")!.getBoundingClientRect().height);
  await page.setViewport({ width: 1000, height: Math.round(h) });
  await sleep(300);
  await webp(page, "conductor-sheet.webp");
  await page.close();
}

// ---------- 3. app screenshots ----------
const STATE = { locale: "en", demoMode: "map", demoModeChosen: true, theme: "light", mapStyle: "map", view3d: false };
async function appPage(opts: { phone: boolean; state?: Record<string, unknown> }) {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((st) => localStorage.setItem("k-connect-settings", JSON.stringify({ state: st, version: 0 })), { ...STATE, ...opts.state });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  if (opts.phone) await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  else await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  return page;
}
async function open(page: Page, path: string, settle = 6000) {
  await page.goto(base + path, { waitUntil: "networkidle2", timeout: 90000 });
  await page.waitForFunction(() => !!(window as unknown as Win).__kmap?.getLayer("bus-pill"), { timeout: 90000 });
  await sleep(settle);
}

const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const admin = (action: string, args: Record<string, unknown> = {}) => rpc<RpcResult>("kc_admin", { p_pass: pass, p_action: action, p_args: args });
const pattern = net.patterns.find((p) => p.id === "4227237")!; // 302 Kimironko → CBD
const stopId = net.stops[pattern.stops[pattern.dists.findIndex((d) => d > 4000)]].id;
const added = await admin("add_conductor", { name: "Website photos", operator: "TEST" });
const cond = await browser.newPage();
try {
  // a test conductor starts driving 302 (simulated GPS)
  await cond.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await cond.goto(`${base}/conductor?replay=1&from=1500`, { waitUntil: "networkidle2" });
  await cond.waitForSelector('input[placeholder="XXXX-XXXX"]', { timeout: 30000 });
  await cond.type('input[placeholder="XXXX-XXXX"]', String(added.code));
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Sign in")?.click());
  await cond.waitForSelector("select", { timeout: 15000 });
  await cond.select("select", "302");
  await sleep(500);
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Kimironko → CBD"))?.click());
  await cond.type("input[maxlength='20']", "RAE 302 T");
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Start trip")?.click());
  await sleep(10000);
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Seats available")?.click());
  await sleep(3000);

  // phone: the map around the live bus
  {
    const p = await appPage({ phone: true });
    await open(p, "/map");
    await p.evaluate(async () => {
      const m = (window as unknown as Win).__kmap;
      const live = m.querySourceFeatures("buses").find((f) => f.properties.kind === "live");
      const c = live ? ((live.geometry as GeoJSON.Point).coordinates as [number, number]) : ([30.105, -1.9505] as [number, number]);
      m.jumpTo({ center: c, zoom: 14.2, padding: { top: 0, bottom: 300, left: 0, right: 0 } });
    });
    await sleep(7000);
    await webp(p, "phone-map.webp");
    await p.close();
  }
  // phone: the stop board with the LIVE 302
  {
    const p = await appPage({ phone: true });
    await open(p, `/stop/${stopId}`, 10000);
    await webp(p, "phone-stop.webp");
    await p.close();
  }
  // phone: Nyabugogo bus park
  {
    const p = await appPage({ phone: true });
    await open(p, "/park/nyabugogo", 8000);
    await webp(p, "phone-park.webp");
    await p.close();
  }
  // phone: a planned journey in the bright line
  {
    const p = await appPage({ phone: true });
    await open(p, "/plan?from=-1.9497,30.1265&fromName=Kimironko&to=-1.9790,30.0420&toName=Nyamirambo", 9000);
    await webp(p, "phone-plan.webp");
    await p.close();
  }
  // desktop: 3D satellite view of the city centre with a bus hover card
  {
    const p = await appPage({ phone: false, state: { view3d: true, mapStyle: "satellite" } });
    await open(p, "/map", 4000);
    await p.evaluate(() => (window as unknown as Win).__kmap.jumpTo({ center: [30.0619, -1.9465], zoom: 14.6, pitch: 62, bearing: -28 }));
    await sleep(16000);
    const bus = await p.evaluate(() => {
      const m = (window as unknown as Win).__kmap;
      const c = m.getCanvas();
      const r = c.getBoundingClientRect();
      // the bus nearest the middle of the open map (right of the side panel)
      const f = m
        .queryRenderedFeatures({ layers: ["bus-pill"] })
        .map((b) => m.project((b.geometry as GeoJSON.Point).coordinates as [number, number]))
        .filter((pt) => pt.x > 600 && pt.y > 250 && pt.y < c.clientHeight - 120)
        .sort((a, b) => Math.hypot(a.x - 980, a.y - 560) - Math.hypot(b.x - 980, b.y - 560))[0];
      return f ? { x: r.left + f.x, y: r.top + f.y } : null;
    });
    if (bus) {
      await p.mouse.move(bus.x, bus.y);
      await sleep(1500);
    }
    await webp(p, "desktop-3d.webp");
    await p.close();
  }
} finally {
  cond.on("dialog", (d) => d.accept());
  await cond.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "End trip")?.click()).catch(() => {});
  await sleep(3000);
  await admin("set_conductor_active", { id: added.id, active: false });
  await rpc("kc_admin_cleanup_tests", { p_pass: pass }); // keep test trips out of the owner's statistics
}

// ---------- 4. link preview image (WhatsApp, Facebook, X) ----------
{
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  const svg = readFileSync(join(OUT, "network.svg"), "utf8");
  const phone = `data:image/webp;base64,${readFileSync(join(OUT, "phone-map.webp")).toString("base64")}`;
  await page.setContent(
    `<html><head><style>
      body{margin:0;width:1200px;height:630px;overflow:hidden;font-family:Inter,"Segoe UI",system-ui,sans-serif;background:#eef2f6;color:#0d1726;position:relative}
      .net{position:absolute;right:-180px;top:-60px;width:1100px;opacity:.28}
      .txt{position:absolute;left:72px;top:96px;width:620px}
      .brand{display:flex;align-items:center;gap:18px;font-size:40px;font-weight:800;letter-spacing:-.02em}
      .mark{width:76px;height:76px;border-radius:23px;background:#0072bb;display:flex;align-items:center;justify-content:center}
      h1{font-size:76px;line-height:1.02;letter-spacing:-.035em;margin:44px 0 22px;font-weight:800}
      p{font-size:30px;color:#566274;margin:0;line-height:1.3}
      .phone{position:absolute;right:86px;top:56px;width:300px;border-radius:44px;background:#0d1726;padding:11px;transform:rotate(3deg);box-shadow:0 30px 60px -20px rgba(13,23,38,.5)}
      .phone img{width:100%;display:block;border-radius:34px}
    </style></head><body>
      <div class="net">${svg}</div>
      <div class="txt">
        <div class="brand"><div class="mark"><svg width="46" height="46" viewBox="0 0 32 32"><path d="M8 6v20M8 16l9-10M8 16l9 10" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="24" cy="16" r="3.6" fill="#fad201"/></svg></div>K-connect</div>
        <h1>Know where your bus is.</h1>
        <p>Live buses in Kigali, minutes to your stop and every bus park. Free, in 4 languages.</p>
      </div>
      <div class="phone"><img src="${phone}"></div>
    </body></html>`,
  );
  await sleep(800);
  await page.screenshot({ path: join(ROOT, "src", "app", "opengraph-image.jpg"), type: "jpeg", quality: 86 });
  copyFileSync(join(ROOT, "src", "app", "opengraph-image.jpg"), join(ROOT, "src", "app", "twitter-image.jpg"));
  writeFileSync(join(ROOT, "src", "app", "opengraph-image.alt.txt"), "K-connect: know where your bus is. Live buses in Kigali on a phone map.");
  writeFileSync(join(ROOT, "src", "app", "twitter-image.alt.txt"), "K-connect: know where your bus is. Live buses in Kigali on a phone map.");
  console.log("opengraph-image.jpg");
}
await browser.close();
