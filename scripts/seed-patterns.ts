// Writes SQL that loads every route pattern (shape + cumulative distances) into kconnect.patterns.
// The server snaps GPS to these exact arrays, so its distances match the app's.
// Usage: node scripts/seed-patterns.ts --upload    → loads them through the passcode-protected kc_admin_seed()
//        node scripts/seed-patterns.ts <outDir>    → writes SQL chunks instead
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cumulative, decodePolyline } from "../src/core/geo.ts";
import type { Network } from "../src/core/types.ts";
import { rpcRetry as rpc, type RpcResult } from "../src/lib/api.ts";

const ROOT = join(import.meta.dirname, "..");
const net: Network = JSON.parse(readFileSync(join(import.meta.dirname, "..", "public", "data", "network.json"), "utf8"));

if (process.argv[2] === "--upload") {
  const pass = readFileSync(join(ROOT, ".admin-passcode.txt"), "utf8").trim().split(/\r?\n/).pop()!.trim();
  const payload = net.patterns.map((p) => {
    const line = decodePolyline(p.shape);
    const cum = cumulative(line);
    return {
      id: p.id,
      ref: p.ref,
      headsign: p.to,
      length: p.length,
      lons: line.map((x) => +x[0].toFixed(5)),
      lats: line.map((x) => +x[1].toFixed(5)),
      cum: cum.map((x) => +x.toFixed(2)),
      dists: p.dists,
    };
  });
  const res = await rpc<RpcResult>("kc_admin_seed", { p_pass: pass, p_patterns: payload });
  console.log(res);
  process.exit(res.ok ? 0 : 1);
}

const out = process.argv[2] ?? join(ROOT, "supabase", "seed");
mkdirSync(out, { recursive: true });
const arr = (xs: number[], dp: number) => `'{${xs.map((x) => x.toFixed(dp)).join(",")}}'`;
const q = (s: string) => `'${s.replace(/'/g, "''")}'`;

const rows = net.patterns.map((p) => {
  const line = decodePolyline(p.shape);
  const cum = cumulative(line);
  return `(${q(p.id)}, ${q(p.ref)}, ${q(p.to)}, ${p.length}, ${arr(line.map((x) => x[0]), 5)}, ${arr(line.map((x) => x[1]), 5)}, ${arr(cum, 2)}, ${arr(p.dists, 1)})`;
});

const CHUNK = 14;
let files = 0;
for (let i = 0; i < rows.length; i += CHUNK) {
  const sql = `insert into kconnect.patterns (id, ref, headsign, length_m, lons, lats, cum, stop_dists) values
${rows.slice(i, i + CHUNK).join(",\n")}
on conflict (id) do update set ref = excluded.ref, headsign = excluded.headsign, length_m = excluded.length_m,
  lons = excluded.lons, lats = excluded.lats, cum = excluded.cum, stop_dists = excluded.stop_dists, updated_at = now();
`;
  writeFileSync(join(out, `seed-patterns-${++files}.sql`), sql);
}
// remove patterns no longer in the network (only if no trips reference them)
writeFileSync(
  join(out, `seed-patterns-cleanup.sql`),
  `delete from kconnect.patterns p where p.id not in (${net.patterns.map((p) => q(p.id)).join(",")})
  and not exists (select 1 from kconnect.trips t where t.pattern_id = p.id);\n`,
);
console.log(`${rows.length} patterns in ${files} files → ${out}`);
