// Copies the MapLibre runtime (main + worker + shared chunk) into public/ so the browser loads the
// shared code once for both the page and the map worker. Runs before dev/build.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const SRC = join(ROOT, "node_modules", "maplibre-gl", "dist");
const { version } = JSON.parse(readFileSync(join(ROOT, "node_modules", "maplibre-gl", "package.json"), "utf8"));
const OUT = join(ROOT, "public", "maplibre", version);
mkdirSync(OUT, { recursive: true });
for (const f of ["maplibre-gl.mjs", "maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs", "maplibre-gl.css"]) copyFileSync(join(SRC, f), join(OUT, f));
console.log(`maplibre ${version} copied to public/maplibre/${version}`);
