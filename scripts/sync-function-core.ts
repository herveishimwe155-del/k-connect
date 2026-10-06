// Copies the shared core modules into the kc-alerts Edge Function (Deno imports them as ./core/*.ts).
// Run after changing src/core, then redeploy the function.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "supabase", "functions", "kc-alerts", "core");
mkdirSync(OUT, { recursive: true });
for (const f of ["eta.ts", "geo.ts", "network.ts", "service.ts", "types.ts", "vehicles.ts", "webpush.ts"]) {
  copyFileSync(join(ROOT, "src", "core", f), join(OUT, f));
}
console.log(`core copied to ${OUT}`);
