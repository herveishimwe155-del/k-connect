// Renders the K-connect app icons from one SVG. Run: node scripts/make-icons.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const ROOT = join(import.meta.dirname, "..");
// "K" whose arms meet a yellow dot: a connection point / bus stop. Rwanda sky blue background.
const svg = (padding: number, radius: number) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="#0072bb"/>
  <g transform="translate(${padding} ${padding}) scale(${(512 - 2 * padding) / 512})">
    <path d="M150 100v312M150 256l150-156M150 256l150 156" stroke="#fff" stroke-width="58" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="372" cy="256" r="56" fill="#fad201"/>
  </g>
</svg>`;

mkdirSync(join(ROOT, "public", "icons"), { recursive: true });
writeFileSync(join(ROOT, "src", "app", "icon.svg"), svg(40, 112).trim());
for (const size of [192, 512]) {
  await sharp(Buffer.from(svg(40, 112))).resize(size, size).png().toFile(join(ROOT, "public", "icons", `icon-${size}.png`));
  // maskable: full-bleed background, logo inside the safe zone
  await sharp(Buffer.from(svg(110, 0))).resize(size, size).png().toFile(join(ROOT, "public", "icons", `maskable-${size}.png`));
}
await sharp(Buffer.from(svg(40, 0))).resize(180, 180).png().toFile(join(ROOT, "src", "app", "apple-icon.png"));
console.log("icons written");
