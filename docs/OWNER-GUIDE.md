# K-connect: owner's guide

**Website:** https://k-connect-sigma.vercel.app (front page, plus /conductors, /partners, /privacy and /terms)
**Live map:** https://k-connect-sigma.vercel.app/map
**Your admin page:** https://k-connect-sigma.vercel.app/admin
**Conductor page:** https://k-connect-sigma.vercel.app/conductor

The website explains K-connect to riders, conductors and partners in the 4 languages. Its contact form lands in your admin page. People who installed K-connect on their home screen open straight onto the map.

---

## 1. What K-connect does

Anyone in Kigali can open the link on their phone, with no app store and no sign-up, and:

- see buses moving on the map, with their route number, where they come from and where they go;
- tap a **stop** to see the next buses and how many minutes away they are;
- tap a **bus park** (Nyabugogo, Downtown, Remera, Kimironko and 19 more) to see the buses there now, the buses arriving in the next 15 minutes, and every route leaving from it;
- on a computer, point the mouse at a **bus** to see where it comes from and how many minutes until its next stop, or at a **bus park** to see every bus in it (on phones, a tap opens the same details);
- plan a trip from A to B: which bus to take, any change of bus, walking, and the total fare. The whole journey is drawn as one bright pink line from start to destination;
- ask for a phone **alert** when a real bus is 3, 5 or 10 minutes from their stop;
- see the fare and how full the bus is (when the conductor reports it);
- switch to **satellite** photos or a **3D view** of Kigali's hills and buildings, and zoom out to all of Rwanda;
- use it in **English, Kinyarwanda, French or Kiswahili**. They can also install it on their home screen ("Add to Home Screen") so it opens like an app and uses little data.

There are 41 routes, 371 stops and 23 bus parks, all taken from OpenStreetMap. Fares come from the same source and match KBS's published prices.

## 2. Where bus positions come from: the honesty rule

| Label on the map | What it is |
| --- | --- |
| **LIVE** (solid colour, green dot) | A real bus. Either its **conductor** shares the position, or **passengers** on it do ("I'm on this bus"). |
| **DEMO** (dashed outline, yellow tag) | A simulated bus that moves on the real routes at realistic speeds. It exists so the app can be tried before many real buses join. |

**Minutes are only shown for LIVE buses.** When a route has no live bus, the stop says *"usually every ~X min"*. Those frequencies are estimates from a 2019 World Bank survey of real Kigali bus trips. Once a real bus shares its position on a route, the demo buses on that route disappear.

## 3. Your control center (admin page)

Open **/admin** and enter your passcode. The passcode is saved only on your computer, in this file:
`C:UsersherveBustrack.admin-passcode.txt`
Keep it private. After 8 wrong tries the page locks for 30 minutes.

The control center has five sections:

- **Overview:** how many phones used K-connect today and over the last 30 days, live buses now, trips shared, active conductors, arrival alerts, the most viewed stops, bus parks and routes, and each conductor's trips this week. Hover over a bar to see its exact number, or open "Show as a table". Phones are counted anonymously (see the website's privacy page), so the numbers show use without identifying anyone.
- **Inbox:** messages from the website's contact form. Reply on WhatsApp or by email with one tap, mark them handled, or delete them. For a conductor asking to join, **Create conductor code** fills in the conductor form for you.
- **Buses & conductors:**
  - *Live trips:* every bus sharing its position right now. You can end a trip if needed.
  - *Conductors:* add a conductor (name, phone, operator). You get a code like `ABCD-2345`, which is **shown only once**. Use **"Send by WhatsApp"** to send it. You can also make a new code, or turn a conductor off.
- **Announcements:** post a message that scrolls at the top of everyone's screen, for example *"Road closed at Sonatubes until 14:00"*. English is required; the other languages are optional.
- **Routes & settings:**
  - *Demo buses:* choose what riders see by default: *Hidden*; *On the map only* (the normal setting); or *Map + minutes*, for presentations to Ecofleet, investors or the City (demo buses then also give minutes, still labelled DEMO).
  - *Routes:* correct a fare, or add Ecofleet's new code (A1, B2…) next to a route number. Riders see it immediately.

## 4. Signing up a conductor (5 minutes)

1. In **/admin → Buses & conductors**, type their name and phone, choose the operator, and press **Add**. (If they wrote through the website, use **Create conductor code** in the Inbox instead.)
2. Press **Send by WhatsApp**. The message contains the code and the link.
3. On the conductor's phone (any Android smartphone with internet and GPS):
   - Open the link and enter the code. This is needed only once on that phone.
   - Choose the **route**, the **direction** and the **bus number plate**, then tap **Start trip** and allow location.
   - Keep the page open. The screen stays on by itself.
   - Tap **Seats available / Few seats / Full** when it changes.
   - Tap **End trip** at the last stop.
4. The screen turns green with "Sharing your bus's position". Within a few seconds the bus appears as **LIVE** for everyone.

**Practical tips for conductors:**

- **Battery:** keep the phone on a charger in the bus. GPS with the screen on uses battery.
- **Data:** it uses only about **1 MB per hour**, so a full day is roughly 10–15 MB.
- **If the phone locks or the page is closed, sharing stops.** A small Android app that keeps sharing in the background is a good next step once you have regular conductors.
- **Wrong route or direction:** the page warns "You seem to be off route". The bus is hidden from riders until the conductor is back on the route.

## 5. Passengers sharing ("I'm on this bus")

Any rider can tap **"I'm on this bus"** on a bus, or **"I'm on a 302 bus to…"** on a route page, while riding. Their phone then shares the bus position.

- Several riders on the same bus are merged into **one** bus.
- If a conductor is also sharing that bus, the conductor's position wins.
- Privacy:
  - Only the bus is shown, never the person.
  - Raw positions are deleted after 24 hours.
  - Sharing stops by itself at the end of the route or when the rider leaves the bus.

## 6. Arrival alerts

On a stop page, under **"Alert me when the bus is near"**:

1. Choose the bus and 3, 5 or 10 minutes.
2. Tap **Turn on alert**.
3. Allow notifications.

The phone immediately gets a confirmation notification, then one alert when a **real** bus gets that close. Alerts last 2 hours.

- **Android:** works in Chrome straight away.
- **iPhone:** the rider must first use **Share → Add to Home Screen**, then open K-connect from that icon. This is an Apple rule.

## 7. What to ask Ecofleet for

Ecofleet has GPS trackers on its buses. With a data feed, every Ecofleet bus would appear LIVE without needing conductors. K-connect is already built to plug it in. Ask for any one of these:

1. **A GTFS-Realtime "VehiclePositions" feed** (a web link). This is the world standard, the same feed Google Maps uses.
2. Or **any web link (API)** that returns each bus's position, route and time, updated every 10–30 seconds.
3. Also helpful: their **current route list with the new codes** (A1, B2…), and timetables.

Arguments that may help:

- It's free for them.
- It reduces crowding at stops.
- K-connect credits Ecofleet as the source.
- It's already live in 4 languages.
- **"Map + minutes" mode** is useful for showing them the experience.

## 8. Costs today, and when they grow

| Service | What it does | Cost now |
| --- | --- | --- |
| Vercel | hosts the website | $0 (Hobby plan) |
| Supabase | database, live positions, alerts | $0. K-connect shares **Tickr's** project, as you chose, in a separate walled-off section |
| OpenFreeMap / OpenStreetMap | map and route data | $0 |

**When K-connect has many daily users** (hundreds of people at the same time), move it to its own Supabase project on the Pro plan, about **$25/month**. Later, a small dedicated "live" server costs about $5–20/month. Nothing needs to change for riders when that happens.

## 9. Known limits (honest list)

- **Bus stops:** route and stop data come from OpenStreetMap volunteers. A few stop names are approximate (shown as "Near …"). Some routes in the 2019 survey (14 of them) aren't mapped in OpenStreetMap yet. New stops can be added on OpenStreetMap by anyone with a free account. Tell your developer to re-import afterwards.
- **"Every ~X min":** these are estimates from 2019 data. They will improve once real buses report positions over time.
- **Translations:** **Kinyarwanda and Kiswahili** were written by Claude and should be checked by native speakers before a public launch.
- **Conductor sharing:** the conductor page works in the phone's browser, so the page must stay open (see section 4).

## 10. Where everything lives (for a future developer)

| What | Where |
| --- | --- |
| Code | private GitHub repo `herveishimwe155-del/k-connect` (also in `C:\Users\herve\Bustrack`) |
| Deploy | `bash scripts/deploy.sh` (Vercel project "k-connect") |
| Database | Supabase project "TImetracker" (shared), schema `kconnect`; changes are in `supabase/migrations/` |
| Alerts | Supabase Edge Function `kc-alerts`, called every 30 seconds while alerts are waiting |
| Refresh route data | `npm run data:fetch`, then `npm run data:build`, then `node scripts/seed-patterns.ts --upload`, then deploy |
| Checks | `npm test`, `node scripts/test-backend.ts`, `node scripts/test-passengers.ts`, `node scripts/test-alerts.ts` |
