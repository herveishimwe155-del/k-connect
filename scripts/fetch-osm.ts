// Downloads Kigali's bus network from OpenStreetMap (Overpass API) into data/raw/.
// Run: node scripts/fetch-osm.ts
// Data © OpenStreetMap contributors, ODbL.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BBOX = "-2.10,29.95,-1.80,30.30"; // south,west,north,east — City of Kigali
const OUT = join(import.meta.dirname, "..", "data", "raw");
const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

const QUERIES: Record<string, string> = {
  // Route relations with inline member geometry (ways + nodes, in route order).
  routes: `[out:json][timeout:180];rel["type"="route"]["route"="bus"](${BBOX});out geom;`,
  // Tags of every node/way referenced by those routes (platform names etc.).
  members: `[out:json][timeout:180];rel["type"="route"]["route"="bus"](${BBOX})->.r;(node(r.r);way(r.r)["public_transport"="platform"];way(r.r)["highway"="platform"];);out tags center;`,
  // Bus parks / stations.
  stations: `[out:json][timeout:120];(nwr["amenity"="bus_station"](${BBOX});nwr["public_transport"="station"]["bus"="yes"](${BBOX}););out geom tags;`,
  // Named places + landmarks for offline search.
  places: `[out:json][timeout:180];(
    node["place"~"^(suburb|neighbourhood|quarter|village|hamlet|town|city)$"]["name"](${BBOX});
    nwr["amenity"~"^(hospital|clinic|university|college|school|marketplace|bank|police|townhall|place_of_worship|cinema|library|courthouse|embassy|fuel)$"]["name"](${BBOX});
    nwr["shop"~"^(mall|supermarket)$"]["name"](${BBOX});
    nwr["tourism"~"^(hotel|museum|attraction)$"]["name"](${BBOX});
    nwr["leisure"~"^(stadium|park)$"]["name"](${BBOX});
    nwr["aeroway"="aerodrome"]["name"](${BBOX});
    nwr["office"="government"]["name"](${BBOX});
  );out tags center;`,
};

async function overpass(query: string): Promise<unknown> {
  let lastErr: unknown;
  for (const url of ENDPOINTS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "User-Agent": "K-connect/0.1 (Kigali bus tracker; data build script)",
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: new URLSearchParams({ data: query }),
        });
        const text = await res.text();
        if (!res.ok || !text.trimStart().startsWith("{")) throw new Error(`${url} ${res.status}: ${text.slice(0, 200)}`);
        const json = JSON.parse(text);
        if (json.remark && /error|timeout/i.test(json.remark)) throw new Error(`${url}: ${json.remark}`);
        return json;
      } catch (err) {
        lastErr = err;
        console.warn(String(err).slice(0, 300));
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }
  throw lastErr;
}

mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
for (const [name, q] of Object.entries(QUERIES)) {
  if (only.length && !only.includes(name)) continue;
  process.stdout.write(`Fetching ${name}… `);
  const json = (await overpass(q)) as { elements: unknown[]; osm3s?: { timestamp_osm_base?: string } };
  writeFileSync(join(OUT, `osm-${name}.json`), JSON.stringify(json));
  console.log(`${json.elements.length} elements (OSM base ${json.osm3s?.timestamp_osm_base ?? "?"})`);
}
