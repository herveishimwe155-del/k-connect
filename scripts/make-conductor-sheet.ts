// Builds the one-page conductor instruction sheet (Kinyarwanda + English) as a printable A4 PDF
// and a phone-friendly PNG for WhatsApp. Button names come from the app's own translations.
// Run: node scripts/make-conductor-sheet.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer from "puppeteer-core";
import QRCode from "qrcode";
import en from "../src/i18n/en.ts";
import rw from "../src/i18n/rw.ts";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "docs", "conductor-sheet");
const SITE = "k-connect-sigma.vercel.app";
const URL = `https://${SITE}/conductor`;
mkdirSync(OUT, { recursive: true });

const qr = await QRCode.toString(URL, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0e1a2a", light: "#ffffff" } });

// one step: Kinyarwanda first (bold), English underneath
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
  :root { --ink: #0e1a2a; --muted: #4f5d70; --line: #d9e1ea; --brand: #0072bb; --soft: #e2f0fa; --sun: #fad201; --live: #12823b; --demo: #8a5a00; --danger: #c62828; }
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
  .before { margin: 5mm 12mm 0; border: 2px solid var(--brand); border-radius: 3mm; padding: 3mm 4mm; display: grid; grid-template-columns: auto 1fr; gap: 1.5mm 4mm; align-items: center; }
  .before h2 { grid-column: 1 / -1; font-family: "Barlow Condensed", sans-serif; font-weight: 800; font-size: 17px; color: var(--brand); }
  .before .ico { width: 9mm; height: 9mm; border-radius: 50%; background: var(--soft); display: grid; place-items: center; }
  .before .ico svg { width: 5.5mm; height: 5.5mm; }
  .before p.rw { font-size: 13.5px; }
  .before p.en { font-size: 12px; }
  ol { list-style: none; padding: 4mm 12mm 0; display: grid; gap: 2.8mm; }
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
  .btn.stop { border-color: var(--danger); color: var(--danger); }
  .btn.stop small { color: var(--danger); }
  .boxes { padding: 4mm 12mm 0; display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
  .box { border-radius: 3mm; padding: 3.5mm 4mm; }
  .box h2 { font-family: "Barlow Condensed", sans-serif; font-weight: 800; font-size: 17px; margin-bottom: 1mm; }
  .box p { font-size: 12px; }
  .box p + p { margin-top: 1mm; }
  .safety { background: #fdecea; border: 2px solid var(--danger); }
  .safety h2 { color: var(--danger); }
  .info { background: var(--soft); }
  footer { margin-top: auto; padding: 3mm 12mm 5mm; border-top: 1px solid var(--line); display: flex; justify-content: space-between; font-size: 11px; color: var(--muted); }
</style></head>
<body><div class="page">
  <header>
    <div class="mark"><svg width="11mm" height="11mm" viewBox="0 0 32 32"><path d="M8 6v20M8 16l9-10M8 16l9 10" stroke="#0072bb" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="24" cy="16" r="3.6" fill="#fad201"/></svg></div>
    <h1>K-connect · ${rw["cond.title"]}<small>Conductor guide · Uko wohereza aho bisi yawe iri</small></h1>
  </header>

  <div class="intro">
    <div class="txt">
      <p class="rw">${rw["cond.intro"]}</p>
      <p class="en">${en["cond.intro"]}</p>
      <span class="link">${SITE}/conductor</span>
    </div>
    <div class="qr">${qr}<small>Skana / Scan</small></div>
  </div>

  <div class="before">
    <h2>Mbere yo gutangira · Before you start</h2>
    <span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="#0072bb" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.1-7-11.5A7 7 0 0 1 19 9.5C19 14.9 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg></span><div><p class="rw">Fungura <b>Location (GPS)</b> kuri telefone.</p><p class="en">Turn on <b>Location (GPS)</b> on the phone.</p></div>
    <span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="#0072bb" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 20V10M12 20V6M17 20V13"/></svg></span><div><p class="rw">Fungura <b>interineti (data)</b>.</p><p class="en">Turn on <b>mobile data</b>.</p></div>
    <span class="ico"><svg viewBox="0 0 24 24" fill="none" stroke="#0072bb" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg></span><div><p class="rw">Telefone nikubaza niba K-connect yamenya aho uri, kanda <b>«Allow / Emera»</b>.</p><p class="en">When the phone asks if K-connect may use your location, tap <b>Allow</b>.</p></div>
  </div>

  <ol>
    ${step(1, `Fungura <b>${SITE}/conductor</b> kuri telefone yawe (cyangwa skana QR code).`, `Open <b>${SITE}/conductor</b> on your phone (or scan the QR code).`)}
    ${step(2, `Andika kode wahawe (urugero: ABCD-2345), ukande «${rw["cond.signIn"]}». Uyandika rimwe gusa.`, `Type the code you were given (e.g. ABCD-2345) and tap "${en["cond.signIn"]}". You only do this once.`)}
    ${step(3, `Muri gare, mbere yo guhaguruka: hitamo <b>${rw["cond.route"]}</b>, <b>${rw["cond.direction"]}</b> na <b>${rw["cond.plate"]}</b>, ukande:`, `At the bus park, before leaving: choose the <b>${en["cond.route"]}</b>, <b>${en["cond.direction"]}</b> and <b>${en["cond.plate"]}</b>, then tap:`, `<div class="btns">${btn(rw["cond.start"], en["cond.start"], "go")}</div>`)}
    ${step(4, "Siga paji ifunguye. Ecran iguma yaka yonyine. Shyira telefone ku muriro (charger).", "Keep the page open. The screen stays on by itself. Keep the phone on a charger.")}
    ${step(5, "Iyo umubare w'abagenzi uhindutse, kanda:", "When the number of passengers changes, tap:", `<div class="btns">${btn(rw["crowd.many"], en["crowd.many"])}${btn(rw["crowd.some"], en["crowd.some"])}${btn(rw["crowd.full"], en["crowd.full"])}</div>`)}
    ${step(6, "Ku cyapa cya nyuma, kanda:", "At the last stop, tap:", `<div class="btns">${btn(rw["cond.end"], en["cond.end"], "stop")}</div>`)}
  </ol>

  <div class="boxes">
    <div class="box safety">
      <h2>Umutekano · Safety</h2>
      <p><b>Umushoferi: kanda «${rw["cond.start"]}» uhagaze muri gare gusa. Ntukoreshe telefone utwaye imodoka.</b></p>
      <p>Drivers: tap "${en["cond.start"]}" only while parked at the bus park. Never use the phone while driving.</p>
    </div>
    <div class="box info">
      <h2>Ibyo ukwiye kumenya · Good to know</h2>
      <p>Ikoresha interineti nke: hafi 1 MB ku isaha. · Uses very little data: about 1 MB per hour.</p>
      <p>Paji nikubwira ko utari ku murongo, suzuma umurongo n'icyerekezo. · If the page says you are off route, check the route and direction.</p>
      <p>Abagenzi ntibabona izina ryawe cyangwa nimero yawe. · Passengers never see your name or number.</p>
    </div>
  </div>

  <footer><span>K-connect · Bisi za Kigali ako kanya · Live buses in Kigali</span><span>${SITE}</span></footer>
</div></body></html>`;

writeFileSync(join(OUT, "conductor-sheet.html"), html);

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 2 });
await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
await page.setContent(html, { waitUntil: "load" });
await new Promise((r) => setTimeout(r, 1500)); // web fonts
await page.evaluate(() => document.fonts.ready);
const overflow = await page.evaluate(() => document.querySelector(".page")!.scrollHeight - document.querySelector(".page")!.clientHeight);
await page.pdf({ path: join(OUT, "K-connect-conductor-sheet.pdf"), format: "A4", printBackground: true, pageRanges: "1" });
await page.screenshot({ path: join(OUT, "K-connect-conductor-sheet.png"), clip: { x: 0, y: 0, width: 794, height: 1123 } });
await browser.close();
console.log(`written to ${OUT} (content overflow: ${overflow}px)`);
