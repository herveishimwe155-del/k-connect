// Browser check for Settings and the clean-map mode, on a phone and on a computer:
// hide every panel, bring them back (button and Escape), large text, hiding the bus count line.
// Usage: MSYS_NO_PATHCONV=1 node scripts/e2e-settings.ts http://localhost:3100
import puppeteer, { type Page } from "puppeteer-core";

const [base = "http://localhost:3100"] = process.argv.slice(2);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  → ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
};
// headless Chrome only draws (and so animates) when a picture is taken
const frames = async (p: Page, n = 6) => {
  for (let i = 0; i < n; i++) {
    await sleep(200);
    // a tiny picture is enough to make it draw a frame (a full one can time out while the 3D map loads)
    await p.screenshot({ type: "jpeg", quality: 10, clip: { x: 0, y: 0, width: 8, height: 8 } }).catch(() => {});
  }
};

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const errors: string[] = [];
try {
  for (const mode of ["phone", "computer"] as const) {
    const page = await browser.newPage();
    page.on("pageerror", (e) => errors.push((e as Error).message));
    if (mode === "phone") await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    else await page.setViewport({ width: 1440, height: 900 });
    await page.goto(`${base}/map`, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
    await page.waitForSelector('button[aria-label="Hide panels"]', { timeout: 30000 });

    await page.click('button[aria-label="Hide panels"]');
    await frames(page);
    const hidden = await page.evaluate(() => ({
      search: [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Search a stop"))?.getBoundingClientRect().bottom ?? 0,
      pill: [...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Show panels"),
      inert: document.querySelectorAll("[inert]").length,
    }));
    check(`${mode}: panels slide away and "Show panels" appears`, hidden.search <= 0 && hidden.pill && hidden.inert >= 2, hidden);

    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Show panels")?.click());
    await frames(page);
    check(`${mode}: "Show panels" brings them back`, (await page.evaluate(() => document.querySelectorAll("[inert]").length)) === 0);

    await page.click('button[aria-label="Hide panels"]');
    await frames(page, 3);
    await page.keyboard.press("Escape");
    await frames(page, 3);
    check(`${mode}: Escape brings them back`, (await page.evaluate(() => document.querySelectorAll("[inert]").length)) === 0);

    await page.goto(`${base}/settings`, { waitUntil: "networkidle2", timeout: 90000 }).catch(() => {});
    await page.waitForSelector('[role="switch"]', { timeout: 30000 });
    const size = async () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
    const pick = (label: string) => page.evaluate((l) => [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((b) => b.textContent === l)?.click(), label);
    await pick("Large");
    await sleep(300);
    const large = await size();
    await pick("Standard");
    await sleep(300);
    check(`${mode}: large text scales the page`, large === "18px" && (await size()) === "16px", large);

    const toggleStatus = () => page.evaluate(() => document.querySelector<HTMLElement>('[role="switch"][aria-label="Bus count and news line"]')?.click());
    await toggleStatus();
    await sleep(300);
    const countShown = () => page.evaluate(() => /\d+ live/.test(document.body.innerText));
    check(`${mode}: the bus count line can be switched off`, !(await countShown()));
    await toggleStatus();
    await sleep(300);
    check(`${mode}: and on again`, await countShown());
    await page.close();
  }
  check("no page errors", errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
}
console.log(failures ? `\n${failures} check(s) failed` : "\nAll settings checks passed.");
process.exitCode = failures ? 1 : 0;
