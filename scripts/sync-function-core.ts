// Copies the shared core modules into the Edge Functions (Deno imports them as ./core/*.ts).
// Run after changing src/core, then redeploy the functions.
import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const FUNCTIONS: Record<string, string[]> = {
  "kc-alerts": ["eta.ts", "geo.ts", "network.ts", "service.ts", "types.ts", "vehicles.ts", "webpush.ts"],
  "kc-sms": ["board.ts", "demo-sim.ts", "eta.ts", "geo.ts", "live-feed.ts", "network.ts", "service.ts", "sms.ts", "types.ts", "vehicles.ts"],
};
for (const [fn, files] of Object.entries(FUNCTIONS)) {
  const out = join(ROOT, "supabase", "functions", fn, "core");
  mkdirSync(out, { recursive: true });
  for (const f of files) copyFileSync(join(ROOT, "src", "core", f), join(out, f));
  console.log(`core copied to ${out}`);
}
