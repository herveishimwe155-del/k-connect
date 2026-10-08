# K-connect — live buses in Kigali

K-connect shows Kigali's buses on a map in real time:

- where each bus is, where it comes from and where it is going
- how many minutes until a bus reaches your stop
- how many buses are at each bus park and where they are heading
- fares, and how often each route usually runs

It works in English, Kinyarwanda, French and Kiswahili, installs on a phone from the browser
(no app store), and uses little mobile data.

**Honesty rule:** a bus marked **LIVE** is a real bus whose conductor or passengers share its
position. **DEMO** buses are simulated from typical timetables so the app can be tried before
many buses join; they are always labelled. Stop boards only show minutes for live buses —
otherwise they say how often the route usually runs.

## Where the data comes from

| Data | Source |
| --- | --- |
| Routes, stops, bus parks, fares | OpenStreetMap (© OpenStreetMap contributors, ODbL) via Overpass |
| Broken route shapes repaired | OSRM routing between consecutive stops (cached in `data/raw/osrm`) |
| Typical speeds and frequencies | 2019 GoMetro / World Bank Kigali survey (`data/raw/gometro`) |
| Live positions | Conductor phones (`/conductor`) and passengers ("I'm on this bus") |

The network is also published as a standard GTFS feed at `/gtfs/k-connect-gtfs.zip`.

## Features

- Glass 3D design: frosted panels over the live 3D map, a time-of-day "service forecast", interactive charts
- Website at `/` (conductors, partners, privacy, terms, contact form → owner's inbox); the map lives at `/map`
- Live map of real (LIVE) and simulated (DEMO) buses, stop boards, bus park boards, route pages
- Conductor page (`/conductor`) and owner control center (`/admin`: anonymous usage stats, inbox, conductors, announcements, routes) — see [docs/OWNER-GUIDE.md](docs/OWNER-GUIDE.md)
- Passengers can share the bus they are on; buses merge; privacy-preserving
- Hover cards on desktop: a bus (from, to, minutes to its next stop) or a bus park (every bus in it)
- Trip planner A → B (changes of bus, walking, fares), drawn as one bright line start to destination
- Arrival alerts by phone notification (Web Push)
- Satellite view, 3D view (hills, 3D buildings, tilt/rotate, globe) and country-wide map (Rwanda)
- English, Kinyarwanda, French, Kiswahili; installable; offline map cache

## For developers

```bash
npm install
npm run dev            # http://localhost:3000
npm test               # core logic tests (ETAs, demo buses, boards)
npm run data:fetch     # re-download OpenStreetMap data into data/raw
npm run data:build     # rebuild public/data/network.json, places.json and the GTFS zip
node scripts/check-network.ts   # sanity checks on the built network
node scripts/test-backend.ts     # live backend checks (needs .admin-passcode.txt)
node scripts/test-passengers.ts  # "I'm on this bus" checks
node scripts/test-alerts.ts      # arrival alert checks
node scripts/make-site-assets.ts http://localhost:3100  # website pictures (needs the dev server)
bash scripts/deploy.sh           # deploy to Vercel production
```

- Database: schema `kconnect` in a shared Supabase project; all access goes through the
  `public.kc_*` functions in `supabase/migrations/`. Alerts: Edge Function
  `supabase/functions/kc-alerts` (run `node scripts/sync-function-core.ts` after changing
  `src/core`, then redeploy it).

- `src/core/` — plain TypeScript shared by the app, scripts and server functions: geometry,
  service model, demo simulation, arrival times, stop and bus park boards.
- `src/components/map/controller.ts` — the MapLibre map (OpenFreeMap tiles, no API key).
- `src/components/sheets/` — the screens (home, stop, bus, bus park, route, all routes).
- `src/i18n/` — translations. `en.ts` is the master; Kinyarwanda and Kiswahili need a native
  speaker's review before launch.
- MapLibre 6 is served from `/public/maplibre/<version>` (copied by `scripts/copy-maplibre.ts`)
  so the page and its map worker share one download.
