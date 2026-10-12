// Browser check for the pilot tools: a rider reports a problem from a stop page, the owner sees it
// in the control centre (Rider reports + This week), prints a QR poster for a bus park, and tries the SMS replies.
// Usage: MSYS_NO_PATHCONV=1 node scripts/e2e-pilot.ts http://localhost:3100 <screenshotDir>
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import puppeteer, { type Page } from "puppeteer-core";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const [base = "http://localhost:3100", out = "shots"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const ROOT = join(import.meta.dirname, "..");
const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
const STOP = "n5426132144";
const NOTE = `E2E pilot ${Date.now()}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
const text = (p: Page) => p.evaluate(() => document.body.innerText);
const clickText = (p: Page, t: string, sel = "button") =>
  p.evaluate((tt, s) => [...document.querySelectorAll<HTMLElement>(s)].find((b) => b.textContent?.trim().startsWith(tt))?.click(), t, sel);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const errors: string[] = [];
try {
  // ---- rider ----
  const rider = await browser.newPage();
  rider.on("pageerror", (e) => errors.push((e as Error).message));
  await rider.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await rider.goto(`${base}/stop/${STOP}`, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
  await rider.waitForFunction(() => document.body.innerText.includes("Report a problem"), { timeout: 60000 });
  await clickText(rider, "Report a problem");
  await sleep(400);
  const opened = await text(rider);
  check("the stop page offers stop-related problems", opened.includes("The bus didn't come") && opened.includes("The stop's name or place is wrong"));
  await clickText(rider, "The bus didn't come");
  await rider.type('textarea[aria-label="Anything to add? (optional)"]', NOTE);
  await clickText(rider, "Send report");
  await rider.waitForFunction(() => document.body.innerText.includes("Thank you. The K-connect team will look at it."), { timeout: 15000 }).catch(() => {});
  check("the rider is thanked", (await text(rider)).includes("Thank you. The K-connect team will look at it."));
  await rider.screenshot({ path: join(out, "pilot-report.png") });

  // ---- owner ----
  const owner = await browser.newPage();
  owner.on("pageerror", (e) => errors.push((e as Error).message));
  owner.on("dialog", (d) => d.accept());
  await owner.setViewport({ width: 1366, height: 900 });
  await owner.goto(`${base}/admin`, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
  await owner.waitForSelector("input[type=password]", { timeout: 30000 });
  await owner.type("input[type=password]", pass);
  await owner.keyboard.press("Enter");
  await owner.waitForFunction(() => document.body.innerText.includes("This week"), { timeout: 30000 }).catch(() => {});
  const overview = await text(owner);
  check("the overview opens with this week's summary", overview.includes("This week") && overview.includes("Rider reports") && overview.includes("Send to WhatsApp"), overview.slice(0, 400));
  await owner.screenshot({ path: join(out, "pilot-week.png") });

  await clickText(owner, "Rider reports");
  await owner.waitForFunction((n) => document.body.innerText.includes(n), { timeout: 15000 }, NOTE).catch(() => {});
  const reports = await text(owner);
  check("the owner sees the report with its stop", reports.includes(NOTE) && reports.includes("Bus didn't come") && reports.includes("Stop:"), reports.slice(0, 600));
  await owner.screenshot({ path: join(out, "pilot-reports.png") });

  await clickText(owner, "Posters & sheets");
  await sleep(500);
  await owner.type('input[aria-label="Find a stop or bus park"]', "Kimironko");
  await sleep(500);
  await owner.evaluate(() => [...document.querySelectorAll<HTMLElement>("button")].find((b) => b.textContent?.includes("bus park") && b.textContent?.includes("Kimironko"))?.click());
  await sleep(1500);
  const posters = await text(owner);
  check("a bus park can be added to the posters", posters.includes("Print 1 poster") && posters.includes("Bisi ikurikiyeho iri he?"), posters.slice(0, 600));
  const qr = await owner.evaluate(() => document.querySelectorAll(".print-area .poster-qr svg").length);
  check("the poster has its QR code ready for printing", qr === 1, qr);
  await owner.screenshot({ path: join(out, "pilot-posters.png") });
  await owner.pdf({ path: join(out, "pilot-poster.pdf"), format: "A4", printBackground: true });
  const pdfPages = (readFileSync(join(out, "pilot-poster.pdf"), "latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  check("printing gives exactly one A4 page per poster", pdfPages === 1, pdfPages);

  await clickText(owner, "SMS service");
  await sleep(500);
  await clickText(owner, "Try it");
  await owner.waitForFunction(() => document.body.innerText.includes("K-connect Kimironko"), { timeout: 60000 }).catch(() => {});
  const sms = await text(owner);
  check("the SMS tester shows the exact reply a rider would get", sms.includes("K-connect Kimironko") && /302>CBD/.test(sms) && /of 160 characters/.test(sms), sms.slice(0, 600));
  check("the SMS page shows today's use and the daily limit", sms.includes("Texts today") && sms.includes("Most replies per day"));
  await owner.screenshot({ path: join(out, "pilot-sms.png") });
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  // remove the test report
  const list = await rpc<RpcResult>("kc_admin_reports", { p_pass: pass, p_action: "list" });
  for (const r of (list.reports as { id: number; note: string | null }[]) ?? []) {
    if (r.note === NOTE) await rpc("kc_admin_reports", { p_pass: pass, p_action: "delete", p_args: { id: r.id } });
  }
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll pilot checks passed.");
process.exitCode = failures ? 1 : 0;
