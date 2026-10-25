# K-connect — live buses in Kigali

K-connect shows Kigali's buses on a map in real time:

- where each bus is, where it comes from and where it is going
- how many minutes until a bus reaches your stop
- how many buses are at each bus park and where they are heading
- what a trip costs (RURA's distance-based fares), and how often each route usually runs

It works in English, Kinyarwanda, French and Kiswahili, installs on a phone from the browser
(no app store), and uses little mobile data.

**Honesty rule:** a bus marked **LIVE** is a real bus whose driver or passengers share its
position. **ESTIMATED** buses are real buses a bus park agent saw leave, placed at the usual
speed (minutes shown with "~"). **DEMO** buses are simulated from typical timetables so the app
can be tried before many buses join; they are always labelled. Stop boards only show minutes for
live and estimated buses — otherwise they say how often the route usually runs.

## Where the data comes from

| Data | Source |
| --- | --- |
| Routes, stops, bus parks | OpenStreetMap (© OpenStreetMap contributors, ODbL) via Overpass |
| Fares | RURA, City of Kigali public transport tariff, April 2026 (distance-based; `src/core/fares.ts`) |
| Broken route shapes repaired | OSRM routing between consecutive stops (cached in `data/raw/osrm`) |
| Typical speeds and frequencies | 2019 GoMetro / World Bank Kigali survey (`data/raw/gometro`) |
| Live positions | Drivers' phones (`/driver`), passengers ("I'm on this bus"), and departures recorded by bus park agents (`/agent`) |

The network is also published as a standard GTFS feed at `/gtfs/k-connect-gtfs.zip`.

## Features

- Design after Apple's interface principles: solid content surfaces, translucent controls only over the map, system font, spring-driven bottom sheet (flick, momentum, soft edges), light/dark following the phone, reduced motion/transparency/contrast respected
- Website at `/` (drivers, partners, privacy, terms, contact form → owner's inbox); the map lives at `/map`
- Pilot tools: printable QR posters for stops and bus parks, rider "report a problem", a weekly summary for the owner, and next buses by SMS (`kc-sms`, test mode until an SMS account is connected)
- Settings page (`/settings`: theme, text size, reduce motion, map look, on-screen panels, language, data saver, alerts, privacy) and a hide-all-panels mode for a clean full-screen map
- Website motion: word-by-word headlines, scroll reveals, tilting cards, a 3D phone stack and a draggable 3D ring of app screens
- Live map of real (LIVE) and simulated (DEMO) buses, stop boards, bus park boards, route pages
- Hands-free driver page (`/driver`), bus park agent page (`/agent`: departures, park board, sign up drivers) and owner control center (`/admin`: usage stats, inbox, live buses, drivers & agents, bus parks, departures, buses, announcements, routes) — see [docs/OWNER-GUIDE.md](docs/OWNER-GUIDE.md)
- Passengers can share the bus they are on; buses merge; privacy-preserving
- Hover cards on desktop: a bus (from, to, minutes to its next stop) or a bus park (every bus in it)
- Trip planner A → B (changes of bus, walking, fares), drawn as one bright line start to destination
- Plan a trip (`/go`, `src/components/rider/`): the rider's home page (the installed app opens here), with a bottom tab bar (Plan · My trips · Tickets · Map): one-tap home/work/favourite places, the next planned trip with a countdown, buses near you, ways to go side by side and a step-by-step plan (where the bus is now, minutes, how full, fare), leave at / arrive by (`planArriveBy`) for any time in the next week, save, alert, calendar reminder and share
- My trips (`/trips`): trips planned for later are saved automatically (`src/lib/trips.ts`, kept on the phone), saved routes, my places
- Seat booking (`/book`, `/tickets`): pick the half hour, pay with MTN MoMo or Airtel Money (test mode until a payment company is connected), QR ticket; agents scan it in `/agent` → Tickets; the owner opens routes and refunds in `/admin` → Seat bookings
- Security page (`/security`) and `/.well-known/security.txt` for partners
- Arrival alerts by phone notification (Web Push)
- GPS trackers in buses: `/api/gps/<key>` accepts OsmAnd/Traccar Client/Traccar forwarding/plain JSON; the owner manages trackers in `/admin` → GPS trackers
- Launch readiness: security headers (CSP, HSTS, no framing), branded 404 and error pages, anonymous client error reports, an owner "System health" panel, deletion of drivers/agents, "Delete my data on this phone", privacy and terms written for Rwanda's Law N° 058/2021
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
node scripts/test-gps.ts [site]  # GPS trackers end to end (needs the app running)
node scripts/test-health.ts [site]  # error reports, System health, deletion, headers, 404
node scripts/test-booking.ts     # seat booking, tickets, agents checking them
node scripts/make-site-assets.ts http://localhost:3100  # website pictures (needs the dev server)
bash scripts/deploy.sh           # deploy to Vercel production
```

- Database: schema `kconnect` in a shared Supabase project; all access goes through the
  `public.kc_*` functions in `supabase/migrations/`. Alerts: Edge Function
  `supabase/functions/kc-alerts` (run `node scripts/sync-function-core.ts` after changing
  `src/core`, then redeploy it).

- Growing: phones poll `kc_live` every 5 s straight from Supabase. With many riders, set
  `NEXT_PUBLIC_LIVE_VIA_SITE=1` so they read `/api/live` instead, which Vercel's CDN shares for
  3 s (`s-maxage=3`): database load then stays flat however many phones are open (at the cost of
  Vercel edge requests).

- `src/core/` — plain TypeScript shared by the app, scripts and server functions: geometry,
  service model, demo simulation, arrival times, stop and bus park boards.
- `src/components/map/controller.ts` — the MapLibre map (OpenFreeMap tiles, no API key).
- `src/components/sheets/` — the screens (home, stop, bus, bus park, route, all routes).
- `src/i18n/` — translations. `en.ts` is the master; Kinyarwanda and Kiswahili need a native
  speaker's review before launch.
- MapLibre 6 is served from `/public/maplibre/<version>` (copied by `scripts/copy-maplibre.ts`)
  so the page and its map worker share one download.
