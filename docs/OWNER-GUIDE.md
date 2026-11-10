# K-connect: owner's guide

**Website:** https://k-connect-sigma.vercel.app (front page, plus /drivers, /partners, /privacy, /terms and /security)
**Plan a trip (what riders use):** https://k-connect-sigma.vercel.app/go
**My trips:** https://k-connect-sigma.vercel.app/trips
**Live map (for operators, and riders who like maps):** https://k-connect-sigma.vercel.app/map
**My tickets:** https://k-connect-sigma.vercel.app/tickets
**Your control center:** https://k-connect-sigma.vercel.app/admin
**Driver page:** https://k-connect-sigma.vercel.app/driver
**Bus park agent page:** https://k-connect-sigma.vercel.app/agent

The website explains K-connect to riders, drivers, bus park agents and partners in the 4 languages. Its contact form lands in your control center.

**Riders first, map second** (since 14 October 2026, after the coaches' feedback): the website's main button is **Plan a trip**, and K-connect opens on **Where to?**: type a destination and get the stop, the bus, where it is now, the minutes until it comes, how full it is, the fare, and (on routes that take bookings) **Book a seat**. The **live map** is one tap away (top right) for riders who want it, and is the main tool for Ecofleet, RURA and bus companies watching the network. Anyone who prefers the map can make it the opening page in Settings.

**The Plan a trip page** (redesigned 25 October 2026 for phones, because riders prefer it to the map) works like a phone app, with a bar at the bottom: **Plan · My trips · Tickets · Map**.
- *First screen:* "Where to?" with one big search box; **Leave now** (tap it for *Leave at* or *Arrive by*, today or any day in the next week); **Home**, **Work** and favourite places as one-tap shortcuts (tap *Set home* the first time); **Your next trip** with a countdown ("Leave in 25 min"); **Buses near you** (the nearest stop and its next buses, live minutes and seats, no map); recent places and the main bus parks.
- *A plan:* the ways to go side by side (fastest first), then the chosen one step by step: walk to this stop, take this bus (where it is now, when it comes, how full), get off here, total time, arrival, fare. Underneath: **Save** (keeps the route for every day), **Alert me** (a phone notification when the bus is 5 minutes from your stop) or, for a trip later, **Reminder** (adds it to the phone's calendar), and **Share** (WhatsApp or any app). **Arrive by** works backwards: "to be in town by 08:00, leave by 07:17".
- *My trips:* every trip planned for later is **saved by itself** here, with a countdown to when to leave; saved routes; and my places (change or remove them). Everything stays on the rider's phone.

**Light and dark:** every screen follows the phone's own light or dark setting. The sun/moon button (website, control center, staff pages, and the map on computers) switches it by hand; on phones it is in Settings.

**Settings** (the gear: top right of the map on phones, bottom of the left bar on computers, or open /settings):
- *Appearance:* Auto / Light / Dark, Standard or Large text, and Reduce motion.
- *Map:* street map or satellite, 2D or 3D, and demo buses (hidden, on the map, or map + minutes).
- *On the map screen:* show or hide the bus count and news line, and today's buses by the hour; or **Hide all panels**.
- *Language*, *Data saver* (buses refresh every 15 seconds instead of 5), the phone's *arrival alerts* (each can be removed), *Privacy* (switch off the anonymous visit count), *About*, and *Reset all settings*.
- *Privacy policy* and *Terms of use* links, and **Delete my data on this phone**: erases everything K-connect keeps on that phone in one tap (settings, alerts, a shared ride) and starts the app fresh.

**See the whole map:** the corner button above "3D" (four corners) tucks every panel away. "Show panels" at the top left, the same corner button, or the Escape key brings them back; opening a bus or stop brings them back too.

---

## 1. What K-connect does

Anyone in Kigali can open the link on their phone, with no app store and no sign-up, and:

- see buses moving on the map, with their route number, where they come from and where they go;
- tap a **stop** to see the next buses and how many minutes away they are;
- tap a **bus park** (Nyabugogo, Downtown, Remera, Kimironko and 19 more) to see the buses there now, what the bus park agent reports (buses waiting per route, when the next one leaves, buses that left in the last hour), the buses arriving in the next 15 minutes, and every route leaving from it;
- on a computer, point the mouse at a **bus** to see where it comes from and how many minutes until its next stop, or at a **bus park** to see every bus in it (on phones, a tap opens the same details);
- plan a trip from A to B: which bus to take, any change of bus, walking, and the total fare. The whole journey is drawn as one bright pink line from start to destination;
- or skip the map completely with **Where to?** (/go), made for small phones: type where you're going and get, in big letters, the stop to walk to (with walking directions), the bus to take, where that bus is right now and how many minutes until it reaches the stop, where to get off, the total time, the arrival time and the fare. On phones, choosing a destination in the map's search opens this page. In Settings, people can choose to have the installed app open on it instead of the map;
- **plan ahead**: choose *Today* or any day in the next week and a time, and get the same step-by-step plan from the usual timetable (buses every ~X min, be at the stop by…), with **Add a reminder to my calendar** (it reminds them 10 minutes before leaving);
- **book and pay for a seat** on routes whose bus company holds seats for K-connect riders (see section 10), and show the ticket's QR code when boarding;
- ask for a phone **alert** when a real bus is 3, 5 or 10 minutes from their stop;
- **report a problem** from any stop, bus, bus park or route page (it reaches your control center; nothing identifies them);
- see what their trip costs and how full the bus is (when the bus park agent or a passenger reports it);
- switch to **satellite** photos or a **3D view** of Kigali's hills and buildings, and zoom out to all of Rwanda;
- use it in **English, Kinyarwanda, French or Kiswahili**. They can also install it on their home screen ("Add to Home Screen") so it opens like an app and uses little data.

There are 41 routes, 371 stops and 23 bus parks, all taken from OpenStreetMap.

**Fares** are RURA's official ones (City of Kigali public transport tariff, April 2026): they are **by distance**. Riders tap their card when they get on and again when they get off, and pay for the kilometres in between: 237 RWF up to 2 km, then for example 326 RWF for 5 km, 504 RWF for 10 km, 948 RWF for 20 km and 1,112 RWF for 25 km (base 59.28 RWF per km, cheaper per km on longer rides). Each bus is paid separately. K-connect works out the exact fare of every trip from the distance ridden, and route pages show the range (for example "237–1,112 RWF, by distance"). When RURA publishes a new table, tell your developer: it is one list in `src/core/fares.ts`. Source: https://www.rura.rw/publications/tariffs

## 2. Where bus positions come from: the honesty rule

| Label on the map | What it is |
| --- | --- |
| **LIVE** (solid colour, green dot) | A real bus whose position is shared right now: by its **driver**'s phone, or by **passengers** on it ("I'm on this bus"). |
| **ESTIMATED** (faded, dashed white edge, "≈" tag) | A real bus that a **bus park agent** saw leave. K-connect places it on the route at the usual speed, so its minutes are shown with "~" (for example "~8 min"). If its driver starts sharing, it becomes LIVE. |
| **DEMO** (dashed outline, yellow tag) | A simulated bus that moves on the real routes at realistic speeds. It exists so the app can be tried before many real buses join. |

**Minutes are only shown for LIVE and ESTIMATED buses.** When a route has neither, the stop says *"usually every ~X min"*. Those frequencies are estimates from a 2019 World Bank survey of real Kigali bus trips. Once a real bus appears on a route, the demo buses on that route disappear.

## 3. Your control center

Open **/admin** and enter your passcode. The passcode is saved only on your computer, in this file:
`C:\Users\herve\Bustrack\.admin-passcode.txt`
Keep it private. After 8 wrong tries the page locks for 30 minutes. You stay signed in until you close the browser tab.

The control center has these sections:

- **Overview:** at the top, **This week**: the last 7 days next to the week before (phones, map opens, boards, trip plans, driver trips, departures, rider reports, messages, SMS), with **Send to WhatsApp** and **Copy** to keep or share it. Below it: how many phones used K-connect today and over the last 30 days, live buses now, trips shared, active drivers, arrival alerts, the most viewed stops, bus parks and routes, and each driver's trips this week. Hover over a bar to see its exact number, or open "Show as a table". Phones are counted anonymously (see the website's privacy page), so the numbers show use without identifying anyone.
- **Inbox:** messages from the website's contact form. Reply on WhatsApp or by email with one tap, mark them handled, or delete them. For a driver or agent asking to join, **Create driver code** fills in the form for you.
- **Seat bookings:** which routes take bookings and how many seats per half hour, seats sold and money taken (today and this week), every upcoming ticket, **Find a ticket** when a rider calls (by ticket code, or the last 3 digits of the phone number they paid with), and **Refund**.
- **Rider reports:** problems riders reported from a stop, bus, bus park or route page ("the bus didn't come", "the stop is in the wrong place", "the bus was full"…), with where it happened and any note. No names or phone numbers. Mark each one **Handled** when done.
- **Live buses:** every bus sharing its position right now. You can end a trip if needed.
- **Drivers & agents:** add a driver, or a bus park agent (choose their bus park). Each gets a personal code like `ABCD-2345`, **shown only once**; use **"Send by WhatsApp"** to send it with the right link. You can move an agent to another bus park, make a new code, or turn someone off. **Delete** erases a person for good (name, phone and code) when they ask you to; their past trips stay in the numbers without their name. The drivers list shows who is sharing right now and who added them.
- **Bus parks:** every bus park with its agent (and when they were last seen), how many departures were recorded today, and the latest board.
- **Departures:** every bus the agents recorded today: time, bus park, route, plate, how full and which agent. A wrong one can be cancelled.
- **Buses:** the number plates seen in the last 30 days, with their last route, how many driver trips and recorded departures, and when they were last seen.
- **GPS trackers:** buses whose own GPS tracker sends its position to K-connect (see section 9). Add a tracker with the bus's plate and route, copy its private link into the tracker, and watch its status: *LIVE on its route*, *Waiting to see which way it goes*, *Silent since …* or *Not seen yet*. You can change a tracker's route or plate, switch it off, give it a new link (the old one stops working), or delete it.
- **Posters & sheets:** type a stop or bus park name, add it, and **Print**. Each A4 poster (Kinyarwanda and English) has a big QR code that opens that place's live board, plus the routes that stop there. Print on paper or "Save as PDF" to send to a print shop. The driver and bus park agent instruction sheets are here too.
- **SMS service:** next buses by text message for people without a smartphone (see section 8).
- **Announcements:** post a short message shown at the top of everyone's screen, for example *"Road closed at Sonatubes until 14:00"*. English is required; the other languages are optional.
- **Routes & settings:**
  - *Demo buses:* choose what riders see by default: *Hidden*; *On the map only* (the normal setting); or *Map + minutes*, for presentations to Ecofleet, investors or the City (demo buses then also give minutes, still labelled DEMO).
  - *Routes:* see each route's fare range (from RURA's table), and add Ecofleet's new code (A1, B2…) next to a route number. Riders see it immediately.
  - *Agents can sign up drivers:* on or off (at most 20 new drivers per agent per day).
- **System health:** one look tells you whether everything works: a coloured dot per part (green = fine, yellow = worth a look, red = needs attention). It shows buses sending positions now (drivers, trackers, passengers), trackers heard in the last 3 minutes, whether the scheduled jobs (alerts, clean-up) ran, errors riders' phones ran into (sent automatically, without personal data), how full the database is, alerts waiting, SMS answered today, and messages and reports waiting for you. If something is red, send a screenshot of this page to your developer.

## 4. Drivers (hands-free)

Signing up takes 5 minutes:

1. In **/admin → Drivers & agents**, choose **Driver**, type their name and phone, choose the operator, and press **Add**. (A bus park agent can also do this from their own page, if you allow it.)
2. Press **Send by WhatsApp**. The message contains the code and the link to **/driver**.
3. On the driver's phone (any smartphone with internet and GPS), **while parked at the bus park**:
   - Open the link and enter the code. This is needed only once on that phone.
   - Choose the **route**, the **direction**, **where the bus stops** ("All the way to CBD", or an earlier stop if the bus turns back before the end of the route) and the **bus number plate**, then tap **Start trip** and allow location.
   - If the plan changes during the trip, **Change** next to "Where does this bus stop?" updates it (while parked). Riders then see "302 to Remera" instead of "302 to CBD", and K-connect stops suggesting that bus for stops after Remera.
   - Put the phone in a holder. **The driver never touches it while driving.** The screen stays on by itself.
   - The trip **ends by itself** at its last stop. A "return trip" button is ready for the way back.
4. Within a few seconds the bus appears as **LIVE** for everyone: in a **pulsing green ring** on the map (easy to spot among the demo buses, even zoomed out), in **Live buses now** at the top of Plan a trip, and with its **number plate** when tapped. The **"1 live"** counter at the top of the map jumps to it. In the control center, **Live buses** lists it with the driver's name and plate, and **Show on map** opens it. Demo buses on that route and direction disappear while it is live. The driver's page also shows today's trips and minutes shared.

**Practical tips for drivers:**

- **Battery:** keep the phone on a charger. GPS with the screen on uses battery.
- **Data:** about **1 MB per hour**, so a full day is roughly 10–15 MB.
- **If the phone locks or the page is closed, sharing stops.** The planned Android app will keep sharing in the background.
- **Wrong route or direction:** the page warns "You seem to be off route". The bus is hidden from riders until it is back on the route.

## 5. Bus park agents

Agents coordinate buses at a bus park. Add them in **/admin → Drivers & agents** (choose **Bus park agent** and their park) and send the code by WhatsApp; it links to **/agent**. On their page they:

- **Record departures:** tap the route, type the plate if they want, choose how full the bus is, and tap **Bus left now**. Riders immediately see it as an ESTIMATED bus with "~" minutes. A mistake can be undone within the hour.
- **Update the park board:** for each route, how many buses are waiting and when the next one leaves. Riders see it on the bus park page.
- **Check tickets:** in the **Tickets** tab, tap **Scan the QR code** and point the camera at the rider's ticket (or type its 8-letter code). A green **Valid ticket** shows the route and time; **Let them on** marks it used, so it can't be shown twice. A ticket for another day or time, already used, or cancelled shows in red.
- **Sign up drivers** (if you allow it in Routes & settings): the driver gets a code to send by WhatsApp.

## 6. Passengers sharing ("I'm on this bus")

Any rider can tap **"I'm on this bus"** on a bus, or **"I'm on a 302 bus to…"** on a route page, while riding. Their phone then shares the bus position.

- Several riders on the same bus are merged into **one** bus.
- If the driver is also sharing that bus, the driver's position wins.
- Privacy:
  - Only the bus is shown, never the person.
  - Raw positions are deleted after 24 hours.
  - Sharing stops by itself at the end of the route or when the rider leaves the bus.

## 7. Arrival alerts

On a stop page, under **"Alert me when the bus is near"**:

1. Choose the bus and 3, 5 or 10 minutes.
2. Tap **Turn on alert**.
3. Allow notifications.

The phone immediately gets a confirmation notification, then one alert when a **real** bus gets that close. Alerts last 2 hours.

- **Android:** works in Chrome straight away.
- **iPhone:** the rider must first use **Share → Add to Home Screen**, then open K-connect from that icon. This is an Apple rule.

## 8. Next buses by SMS

People with a basic phone text **BISI** (or **BUS**) and a stop or bus park name, for example *BISI Kimironko* or *BISI 302 Remera*, and get one SMS back with the next buses: real minutes when a driver or agent shares them (with "~" for estimated), otherwise how often each route usually comes. Replies are in Kinyarwanda, or English when the text is in English, and always fit in one SMS.

**Today it runs in test mode:** in **/admin → SMS service** you can type any text and see the exact reply. Nothing is sent until an SMS account is connected:

1. Open an account at **Africa's Talking** for Rwanda and add a little credit.
2. Ask them for a **shared short code with a keyword** (BISI and BUS). The cheap option: roughly RWF 13,000 a month on MTN and RWF 35,000 on Airtel, plus a few francs per text received and sent (these are older published prices: ask them to confirm). A dedicated short code of our own costs much more (about RWF 600,000 to set up, 6 weeks of approval).
3. Tell your developer when they ask for a **callback address**, and give the username, API key and short code in a file on your computer, not in chat.

**Cost control:** each phone gets at most 10 replies an hour and 30 a day, and there is a daily limit for everyone (300 to start, changeable in SMS service). Phone numbers are never stored, only a scrambled code.

## 9. GPS trackers in buses (what to put in the bus)

A bus does not need a driver's phone to be LIVE: its **GPS tracker** can send its position straight to K-connect. K-connect then works out the route direction by itself (from the way the bus moves), shows the bus LIVE with minutes at every stop, and ends the trip at the last stop. Positions every 5 to 15 seconds work best.

**To connect a bus:**

1. In **/admin → GPS trackers**, press **Add tracker**: a name (for example "Bus 12"), the number plate, the route, the operator, and the tracker's ID/IMEI if it goes through a tracking server.
2. Copy the tracker's **private link** (it looks like `https://k-connect-sigma.vercel.app/api/gps/…`).
3. Put that link in the tracker. Any of these works:
   - **A phone left in the bus** with the free **Traccar Client** app (Android or iPhone): *Server URL* = the private link, *Frequency* = 10 seconds. It keeps working with the screen locked. This is the cheapest way to start (an old Android phone and a charger).
   - **A GPS tracker box** that can send to a web address (often called HTTP, OsmAnd or "custom server" mode): give it the private link.
   - **A company tracking server** (for example Traccar, used by most fleets): add each tracker with its ID/IMEI, then set the server to forward positions to the **fleet address** shown on the page. One address covers all their buses.
4. Within a minute of the bus moving along its route, it shows **LIVE** on the map, and the tracker shows *LIVE on its route* in your control center.

**Safety built in:** a wrong or old link is refused; positions older than 3 minutes, outside Kigali or impossible jumps are ignored; a switched-off tracker is ignored; the public sees the bus, never a person. If a link leaks, press **New link** and update the tracker.

**Checked:** the whole path (tracker → website → database → LIVE bus on the map → trip ends at the last stop) is tested automatically by `scripts/test-gps.ts`, with all four formats trackers use (OsmAnd, Traccar Client, Traccar forwarding and plain JSON).

## 10. Seat booking: plan ahead and pay

**For riders:** in *Where to?* they choose a day (up to a week ahead) and a time, then **Book a seat** on a bus leg. They pick the half hour their bus leaves their stop (each shows the seats left), choose MTN MoMo or Airtel Money, type their number, and pay. They get a ticket with a QR code, saved on their phone under **Tickets** (in the bar at the bottom of *Plan a trip*). They show it to the bus park agent or driver, who scans it. They can cancel and get a refund until 30 minutes before.

**The price** is RURA's official fare for that ride's distance, worked out by K-connect's server (a phone can't change it).

**What is ready now:** everything, in **TEST mode**: tickets are real and work end to end, but no money is taken, and they are marked TEST. The control center says so at the top of *Seat bookings*.

**To take real money, three things are needed (only you can do them):**

1. **A bus company that agrees to hold seats.** Kigali buses are first come, first served today, so a company must agree, for example on one or two routes for a pilot: *"On route 302, keep 10 seats every half hour for K-connect ticket holders; your agents and drivers check the QR code."* Then open that route in **Seat bookings** with that number of seats. Agree in writing how the money is shared (for example K-connect keeps a small booking fee and pays the fare to the company every week).
2. **A business registration and a merchant account** with a licensed payment company that handles MTN MoMo and Airtel Money (for example Paypack, Flutterwave, IremboPay or MTN's own MoMo API). They usually ask for an RDB business registration. Because the money passes through K-connect for the bus company, ask the payment company (or a lawyer) whether the National Bank of Rwanda needs anything more for your case.
3. **The account's keys**, put by you in a private file on your computer (never sent by chat), so your developer can switch payments from TEST to real. Until then, nothing changes for riders except the TEST label.

**Checked:** `scripts/test-booking.ts` books seats until a bus is full, checks the price against RURA's table, has an agent let a rider on, refuses a ticket used twice or forged, cancels and refunds, and cleans up after itself.

## 11. What to ask Ecofleet for

Ecofleet has GPS trackers on its buses. With a data feed, every Ecofleet bus would appear LIVE without needing drivers' phones. K-connect is already built to plug it in. Ask for any one of these:

1. **The simplest:** point their tracking server at K-connect's fleet address (section 9). Nothing to build on their side: it's a setting in most tracking systems.
2. **A GTFS-Realtime "VehiclePositions" feed** (a web link). This is the world standard, the same feed Google Maps uses.
3. Or **any web link (API)** that returns each bus's position, route and time, updated every 10–30 seconds.
4. Also helpful: their **current route list with the new codes** (A1, B2…), and timetables.

Arguments that may help:

- It's free for them.
- It reduces crowding at stops.
- K-connect credits Ecofleet as the source.
- It's already live in 4 languages.
- **"Map + minutes" mode** is useful for showing them the experience.

## 12. Costs today, and when they grow

| Service | What it does | Cost now |
| --- | --- | --- |
| Vercel | hosts the website | $0 (Hobby plan) |
| Supabase | database, live positions, alerts | $0. K-connect shares **Tickr's** project, as you chose, in a separate walled-off section |
| OpenFreeMap / OpenStreetMap | map and route data | $0 |
| Africa's Talking (when connected) | next buses by SMS | about RWF 13,000–48,000 a month for the shared short code, plus a few francs per text |

**When K-connect has many daily users** (hundreds of people at the same time), move it to its own Supabase project on the Pro plan, about **$25/month** (it also adds daily backups). K-connect can also share each live snapshot between all riders for 3 seconds through the website (one switch for your developer: `NEXT_PUBLIC_LIVE_VIA_SITE=1`), so the database answers a few times a minute instead of once per phone. Nothing needs to change for riders when that happens.

## 13. Known limits (honest list)

- **Bus stops:** route and stop data come from OpenStreetMap volunteers. A few stop names are approximate (shown as "Near …"). Some routes in the 2019 survey (14 of them) aren't mapped in OpenStreetMap yet. New stops can be added on OpenStreetMap by anyone with a free account. Tell your developer to re-import afterwards.
- **"Every ~X min":** these are estimates from 2019 data. They will improve once real buses report positions over time.
- **ESTIMATED buses** assume the usual speed. Traffic can make them a few minutes early or late, which is why their minutes carry "~".
- **Translations:** **Kinyarwanda and Kiswahili** were written by Claude and should be checked by native speakers before a public launch.
- **Driver sharing:** the driver page works in the phone's browser, so the page must stay open (see section 4).

## 14. Before the public launch: your checklist

K-connect is built to be safe and respectful of privacy (no accounts, no tracking, encrypted connections, scrambled phone numbers and addresses, security rules on every page, and a privacy page and terms written for Rwanda's data protection law). A few steps can only be done by you, as the person responsible:

1. **Register with the NCSA.** Rwanda's data protection law (Law N° 058/2021) asks anyone who processes personal data to register with the National Cyber Security Authority's Data Protection Office (dpo.gov.rw). It is done online.
2. **Ask for authorization to store data outside Rwanda.** K-connect's database is in Germany (Supabase, EU) and the website on Vercel's worldwide network. The same law asks for an authorization from the NCSA for this; request it when you register. (If you prefer, the database can later move to a host in Rwanda.)
3. **Turn on backups.** The free database plan has no automatic backups. The Pro plan ($25/month) keeps daily copies. Until then, your developer can download a copy before each big change.
4. **Get native speakers to read** the Kinyarwanda and Kiswahili texts, including the privacy page summary and the new Settings lines.
5. **A name of your own:** a web address like `kconnect.rw` looks more trustworthy than `k-connect-sigma.vercel.app` (about RWF 15,000–25,000 a year for a .rw address). Printed posters should use the final address.
6. **Answer data requests within 30 days.** If someone writes through the contact form asking what K-connect holds about them, or to delete it: drivers and agents can be deleted in *Drivers & agents*; riders can erase their phone's data themselves in Settings; for anything else, ask your developer.
7. **Keep an eye on System health** once a day during the pilot.
8. **Before taking real money:** the bus company agreement and the merchant account described in section 10.
9. **Before a city-wide launch:** pay for an independent security test (a "penetration test") by a Rwandan or regional firm, and show its report to partners. Big partners often ask for one; the security page (/security) already explains the protections in place.

## 15. How it looks, and why

The design follows Apple's interface principles: content first, on plain surfaces; see-through panels only for the controls that float over the map; the phone's own font (nothing to download); the bottom panel follows the finger, can be flicked, and eases softly into place; and it respects the phone's settings for less motion, less transparency and more contrast.

The website moves like the M.Darlene site: headlines rise word by word, sections slide in as you scroll, cards lean towards the mouse, three phones float in 3D and follow the mouse, a ribbon of real routes glides past, numbers count up, and a 3D ring of app screens can be dragged and spun. All of it stays still for people who switch on "Reduce motion".

## 16. Where everything lives (for a future developer)

| What | Where |
| --- | --- |
| Code | private GitHub repo `herveishimwe155-del/k-connect` (also in `C:\Users\herve\Bustrack`) |
| Deploy | `bash scripts/deploy.sh` (Vercel project "k-connect") |
| Database | Supabase project "TImetracker" (shared), schema `kconnect`; changes are in `supabase/migrations/` |
| Alerts | Supabase Edge Function `kc-alerts`, called every 30 seconds while alerts are waiting |
| SMS | Supabase Edge Function `kc-sms` (secrets `SMS_WEBHOOK_KEY`, `AT_USERNAME`, `AT_API_KEY`, `AT_SHORTCODE`); try replies with `GET …/functions/v1/kc-sms?test=BISI%20Kimironko`. After changing `src/core`, run `node scripts/sync-function-core.ts` and redeploy both functions |
| Refresh route data | `npm run data:fetch`, then `npm run data:build`, then `node scripts/seed-patterns.ts --upload`, then deploy |
| Seat booking | `src/components/BookSeat.tsx`, `Tickets.tsx`, `staff/TicketCheck.tsx`, `admin/Bookings.tsx`, `src/lib/tickets.ts`; database `kconnect.tickets`, `kconnect.booking_routes`, functions `kc_book`, `kc_ticket`, `kc_ticket_cancel`, `kc_staff_ticket`, `kc_admin_bookings`; the setting `payment_mode` is `test` until a payment company is connected |
| GPS trackers | trackers post to `/api/gps/<private link or fleet key>` (`src/app/api/gps`, formats in `src/core/gps-parse.ts`), stored by `public.kc_gps` → `kconnect.gps_ingest` |
| Errors and health | phones report errors with `src/lib/errors.ts` → `public.kc_client_error` (kept 30 days); the System health panel reads `public.kc_admin_health` |
| Security headers | `next.config.ts` (Content-Security-Policy, HSTS, no framing); the map's tile, satellite and terrain hosts must stay allowed there |
| Website pictures | `node scripts/make-site-assets.ts http://localhost:3100` (with the app running), `node scripts/make-driver-sheet.ts` and `node scripts/make-agent-sheet.ts` for the instruction sheets |
| Checks | `npm test`, `node scripts/test-backend.ts`, `node scripts/test-passengers.ts`, `node scripts/test-alerts.ts`, `node scripts/test-roles.ts`, `node scripts/test-reports.ts`, `node scripts/test-gps.ts` (GPS trackers end to end, needs the app running), `node scripts/test-health.ts` (error reports, System health, deleting a person, security headers, 404 page), `node scripts/test-booking.ts` (seat booking, tickets, agents checking them), and the browser checks `scripts/e2e-*.ts` (including `e2e-settings.ts` for Settings and the hide-panels mode, `e2e-pilot.ts` for reports, the weekly summary, posters and SMS, and `e2e-go.ts` for the Plan a trip page: search, live result, buses near you, planning for tomorrow, My trips and home) |
