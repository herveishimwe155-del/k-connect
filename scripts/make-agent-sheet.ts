// Builds the one-page bus park agent sheet (Kinyarwanda + English) as a printable A4 PDF and a
// phone-friendly PNG for WhatsApp, in the same style as the driver sheet. Button names come from
// the app's own translations. The PDF is also copied to the website (public/site).
// Run: node scripts/make-agent-sheet.ts
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import QRCode from "qrcode";
import en from "../src/i18n/en.ts";
import rw from "../src/i18n/rw.ts";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "docs", "agent-sheet");
const SITE = "k-connect-sigma.vercel.app";
const URL = `https://${SITE}/agent`;
mkdirSync(OUT, { recursive: true });

const qr = await QRCode.toString(URL, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0e1a2a", light: "#ffffff" } });

const step = (n: number, kin: string, eng: string, extra = "") => `
  <li>
    <span class="n">${n}</span>
    <div><p class="rw">${kin}</p><p class="en">${eng}</p>${extra}</div>
  </li>`;
const btn = (kin: string, eng: string, cls = "") => `<span class="btn ${cls}"><b>${kin}</b><small>${eng}</small></span>`;

const html = `<!doctype html>
<html lang="rw"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&family=Barlow+Condensed:wght@700;800&display=swap">
<style>
  @page { size: A4; margin: 0; }
  :root { --ink: #0e1a2a; --muted: #4f5d70; --line: #d9e1ea; --brand: #0072bb; --soft: #e2f0fa; --sun: #fad201; --live: #12823b; --danger: #c62828; }
  * { box-sizing: border-box; margin: 0; }
  html, body { width: 210mm; height: 297mm; }
  body { font-family: "Atkinson Hyperlegible", "Segoe UI", Arial, sans-serif; color: var(--ink); background: #fff; font-size: 13.5px; line-height: 1.35; }
  .page { height: 297mm; display: flex; flex-direction: column; }
  header { background: var(--brand); color: #fff; padding: 7mm 12mm 5mm; display: flex; align-items: center; gap: 6mm; }
  .mark { width: 15mm; height: 15mm; border-radius: 4mm; background: #fff; display: grid; place-items: center; flex-shrink: 0; }
  h1 { font-family: "Barlow Condensed", "Arial Narrow", sans-serif; font-weight: 800; font-size: 34px; line-height: 1; }
  h1 small { display: block; font-size: 17px; font-weight: 700; opacity: 0.85; margin-top: 2px; letter-spacing: 0.02em; }
  .intro { padding: 4mm 12mm 0; display: flex; gap: 6mm; align-items: center; }
  .intro .txt { flex: 1; }
  .intro .rw { font-size: 16px; font-weight: 700; }
  .intro .en { color: var(--muted); }
  .qr { width: 28mm; text-align: center; flex-shrink: 0; }
  .qr svg { width: 28mm; height: 28mm; display: block; }
  .qr small { display: block; font-size: 10.5px; color: var(--muted); margin-top: 1mm; }
  .link { display: inline-block; margin-top: 2.5mm; font-weight: 700; font-size: 15px; background: var(--soft); color: var(--brand); padding: 1.5mm 3mm; border-radius: 2mm; }
  h2.part { margin: 5mm 12mm 0; font-family: "Barlow Condensed", sans-serif; font-weight: 800; font-size: 19px; color: var(--brand); border-bottom: 2px solid var(--soft); padding-bottom: 1mm; }
  ol { list-style: none; padding: 3mm 12mm 0; display: grid; gap: 2.6mm; }
  li { display: grid; grid-template-columns: 10mm 1fr; gap: 4mm; align-items: start; }
  .n { width: 10mm; height: 10mm; border-radius: 50%; background: var(--brand); color: #fff; display: grid; place-items: center; font-family: "Barlow Condensed", sans-serif; font-weight: 800; font-size: 21px; }
  .rw { font-weight: 700; font-size: 14.5px; }
  .en { color: var(--muted); font-size: 12.5px; }
  .btns { display: flex; flex-wrap: wrap; gap: 2mm; margin-top: 1.6mm; }
  .btn { display: inline-flex; flex-direction: column; align-items: center; justify-content: center; border: 2px solid var(--line); border-radius: 3mm; padding: 1.2mm 3.5mm; min-width: 27mm; text-align: center; }
  .btn b { font-size: 13px; }
  .btn small { font-size: 10.5px; color: var(--muted); }
  .btn.go { background: var(--live); border-color: var(--live); color: #fff; }
  .btn.go small { color: #dcf5e4; }
  .btn.blue { background: var(--brand); border-color: var(--brand); color: #fff; }
  .btn.blue small { color: #e2f0fa; }
  .boxes { padding: 5mm 12mm 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
  .box { border-radius: 3mm; padding: 3.5mm 4mm; }
  .box h2 { font-family: "Barlow Condensed", sans-serif; font-weight: 800; font-size: 17px; margin-bottom: 1mm; }
  .box p { font-size: 12px; }
  .box p + p { margin-top: 1mm; }
  .tip { background: #fff7d6; border: 2px solid var(--sun); }
  .info { background: var(--soft); }
  footer { margin-top: auto; padding: 3mm 12mm 5mm; border-top: 1px solid var(--line); display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
</style></head>
<body><div class="page">
  <header>
    <div class="mark"><svg width="11mm" height="11mm" viewBox="0 0 32 32"><path d="M8 6v20M8 16l9-10M8 16l9 10" stroke="#0072bb" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="24" cy="16" r="3.6" fill="#fad201"/></svg></div>
    <h1>K-connect · ${rw["agt.title"]}<small>Bus park agent guide · Uko wandika bisi zigenda n'uko wuzuza ikibaho cya gare</small></h1>
  </header>

  <div class="intro">
    <div class="txt">
      <p class="rw">${rw["agt.intro"]}</p>
      <p class="en">${en["agt.intro"]}</p>
      <span class="link">${SITE}/agent</span>
    </div>
    <div class="qr">${qr}<small>Skana / Scan</small></div>
  </div>

  <h2 class="part">Gutangira · Getting started</h2>
  <ol>
    ${step(1, `Fungura <b>${SITE}/agent</b> kuri telefone (cyangwa skana QR code), wandike kode wahawe na K-connect, ukande «${rw["cond.signIn"]}».`, `Open <b>${SITE}/agent</b> on your phone (or scan the QR code), type the code K-connect gave you and tap "${en["cond.signIn"]}".`)}
    ${step(2, `Hitamo gare ukoreramo. Ushobora kuyihindura nyuma: «${rw["agt.changePark"]}».`, `Choose the bus park you work at. You can change it later: "${en["agt.changePark"]}".`)}
  </ol>

  <h2 class="part">Bisi igiye · A bus leaves</h2>
  <ol>
    ${step(3, `Mu gice «${rw["agt.tabDepart"]}», kanda umuhanda wa bisi igiye.`, `In "${en["agt.tabDepart"]}", tap the route of the bus that is leaving.`)}
    ${step(4, "Andika pulaki (si ngombwa) n'uko yuzuye, hanyuma ukande:", "Type the number plate (optional) and how full it is, then tap:", `<div class="btns">${btn(rw["agt.left"], en["agt.left"], "go")}</div>`)}
    ${step(5, `Abagenzi bahita bayibona ku ikarita nka bisi «≈ ${rw["tag.estimated"]}» n'iminota. Wibeshye? Kanda «${rw["agt.undo"]}».`, `Riders see it on the map straight away as an "≈ ${en["tag.estimated"]}" bus with minutes. Made a mistake? Tap "${en["agt.undo"]}".`)}
  </ol>

  <h2 class="part">Ikibaho cya gare · The park board</h2>
  <ol>
    ${step(6, `Mu gice «${rw["agt.tabBoard"]}», ku muhanda wose: umubare wa bisi zitegereje (− / +) n'igihe iya mbere izahagurukira. Hanyuma ukande:`, `In "${en["agt.tabBoard"]}", for each route: how many buses are waiting (− / +) and when the next one leaves. Then tap:`, `<div class="btns">${btn(rw["agt.saveBoard"], en["agt.saveBoard"], "blue")}</div>`)}
  </ol>

  <div class="boxes">
    <div class="box tip">
      <h2>Inama · Tips</h2>
      <p><b>Andika bisi ikimara kugenda</b> — iminota abagenzi babona izaba ari yo. Vugurura ikibaho buri minota 30.</p>
      <p>Record each bus as soon as it leaves, so riders' minutes are right. Update the board every 30 minutes.</p>
    </div>
    <div class="box info">
      <h2>Abashoferi · Drivers</h2>
      <p>Niba K-connect yabyemeye, ushobora kwandikisha umushoferi mu gice «${rw["agt.tabDrivers"]}» ukamwoherereza kode kuri WhatsApp.</p>
      <p>If K-connect allows it, you can sign up a driver in "${en["agt.tabDrivers"]}" and send their code by WhatsApp.</p>
    </div>
  </div>

  <footer><span>K-connect · Bisi za Kigali ako kanya · Live buses in Kigali</span><span>${SITE}</span></footer>
</div></body></html>`;

writeFileSync(join(OUT, "agent-sheet.html"), html);

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 2 });
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
await page.setContent(html, { waitUntil: "load" });
await new Promise((r) => setTimeout(r, 1500)); // web fonts
await page.evaluate(() => document.fonts.ready);
const overflow = await page.evaluate(() => document.querySelector(".page")!.scrollHeight - document.querySelector(".page")!.clientHeight);
await page.pdf({ path: join(OUT, "K-connect-agent-sheet.pdf"), format: "A4", printBackground: true, pageRanges: "1" });
await page.screenshot({ path: join(OUT, "K-connect-agent-sheet.png"), clip: { x: 0, y: 0, width: 794, height: 1123 } });
await browser.close();
copyFileSync(join(OUT, "K-connect-agent-sheet.pdf"), join(ROOT, "public", "site", "k-connect-agent-sheet.pdf"));
console.log(`written to ${OUT} and public/site (content overflow: ${overflow}px)`);
