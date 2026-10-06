// Sanity checks for public/data/network.json. Run: node scripts/check-network.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cumulative, decodePolyline, haversine } from "../src/core/geo.ts";
import type { Network } from "../src/core/types.ts";

const n: Network = JSON.parse(readFileSync(join(import.meta.dirname, "..", "public", "data", "network.json"), "utf8"));
const problems: string[] = [];
const used = new Set<number>();

for (const p of n.patterns) {
  const line = decodePolyline(p.shape);
  const len = cumulative(line).at(-1)!;
  if (Math.abs(len - p.length) > 50) problems.push(`${p.ref} ${p.id}: stored length ${p.length} ≠ shape ${Math.round(len)}`);
  if (p.stops.length < 2) problems.push(`${p.ref} ${p.id}: fewer than 2 stops`);
  for (let k = 0; k < p.stops.length; k++) {
    used.add(p.stops[k]);
    if (k && p.dists[k] < p.dists[k - 1]) problems.push(`${p.ref} ${p.id}: stop order goes backwards at ${n.stops[p.stops[k]].name}`);
    if (k) {
      const a = n.stops[p.stops[k - 1]];
      const b = n.stops[p.stops[k]];
      const straight = haversine([a.lon, a.lat], [b.lon, b.lat]);
      const along = p.dists[k] - p.dists[k - 1];
      if (along > straight * 2.5 + 500) problems.push(`${p.ref} ${p.id}: loop between "${a.name}" and "${b.name}" (${Math.round(along)} m vs ${Math.round(straight)} m)`);
    }
  }
  if (!n.routes.some((r) => r.ref === p.ref)) problems.push(`${p.ref} ${p.id}: no route`);
}
n.stops.forEach((s, i) => {
  if (!used.has(i)) problems.push(`stop ${s.id} "${s.name}" not used by any route`);
  if (!s.name) problems.push(`stop ${s.id} has no name`);
});
for (const pk of n.parks) if (!pk.stops.length) problems.push(`park ${pk.name} has no stops`);
for (const r of n.routes) if (r.fare == null) problems.push(`route ${r.ref}: no fare`);

console.log(`${n.routes.length} routes, ${n.patterns.length} patterns, ${n.stops.length} stops, ${n.parks.length} parks`);
console.log(problems.length ? problems.join("\n") : "No problems found.");
process.exitCode = problems.some((p) => !p.includes("no fare")) ? 1 : 0;
