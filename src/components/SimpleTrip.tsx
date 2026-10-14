"use client";
// "Where to?" for people who don't want the map: type a destination and get one clear answer —
// walk to this stop, take this bus (where it is now and when it comes), get off here, how long and
// how much, and how full the bus is. Big type, one column, made for small phones. Uses the same planner
// and live buses as the map, and refreshes itself. Riders can also plan for later or another day
// (from the usual timetable), add a reminder to their calendar, and book a seat where bus companies take
// bookings. The live map is one tap away for those who want it.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { extrapolate } from "@/core/eta.ts";
import { rideFare } from "@/core/fares.ts";
import type { LngLat } from "@/core/geo.ts";
import type { NetIndex } from "@/core/network.ts";
import { planTrips, type Journey, type RideLeg } from "@/core/planner.ts";
import { bandAt, kigaliSeconds } from "@/core/service.ts";
import { useFleet, useNow } from "@/lib/fleet.ts";
import { fmtClock, fmtDistance } from "@/lib/format.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { locateUser, useApp, useLocale, useT } from "@/lib/store.ts";
import { kigaliDay, kigaliHM, kigaliTime, useBookable } from "@/lib/tickets.ts";
import { dayLabel } from "./BookSeat.tsx";
import BrandMark from "./BrandMark.tsx";
import {
  IconBell,
  IconChevron,
  IconClock,
  IconClose,
  IconLocate,
  IconMap,
  IconPark,
  IconPlace,
  IconSearch,
  IconStop,
  IconTicket,
  IconWalk,
} from "./icons.tsx";
import { loadPlaces, norm, score } from "./SearchOverlay.tsx";
import ThemeToggle from "./ThemeToggle.tsx";
import { CrowdBadge, KindTag, RouteChip } from "./ui.tsx";

interface Spot {
  name: string;
  lat: number;
  lon: number;
  kind: "park" | "stop" | "place";
}
const parseLL = (s: string | null): LngLat | null => {
  const m = s?.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/);
  return m ? [+m[2], +m[1]] : null;
};
const mins = (s: number) => Math.max(1, Math.round(s / 60));
const ll = (p: Spot) => `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;

/** Find a place: bus parks first, then stops (one per name), then neighbourhoods and landmarks. */
function useSpotSearch(q: string): Spot[] {
  const ix = useApp((s) => s.net);
  const places = useApp((s) => s.places);
  useEffect(() => {
    loadPlaces();
  }, []);
  return useMemo(() => {
    const nq = norm(q);
    if (!ix || nq.length < 2) return [];
    const parks = ix.net.parks.map((p) => ({
      x: { name: p.name, lat: p.lat, lon: p.lon, kind: "park" as const },
      s: score(norm(p.name), nq) + 5,
    }));
    const seen = new Set<string>();
    const stops = ix.net.stops
      .map((s) => ({ x: { name: s.name, lat: s.lat, lon: s.lon, kind: "stop" as const }, s: score(norm(s.name), nq) }))
      .filter((r) => r.s > 0 && !seen.has(r.x.name) && seen.add(r.x.name));
    const pl = (places ?? []).map((p) => ({ x: { name: p.n, lat: p.lat, lon: p.lon, kind: "place" as const }, s: score(norm(p.n), nq) }));
    return [...parks, ...stops, ...pl]
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 8)
      .map((r) => r.x);
  }, [q, ix, places]);
}

function SpotIcon({ kind }: { kind: Spot["kind"] }) {
  const Icon = kind === "park" ? IconPark : kind === "stop" ? IconStop : IconPlace;
  return <Icon size={22} className={kind === "place" ? "text-muted" : "text-brand"} />;
}

/** A big search field with its results right under it. */
function SpotPicker({ placeholder, onPick, autoFocus }: { placeholder: string; onPick: (s: Spot) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const results = useSpotSearch(q);
  return (
    <div>
      <label className="flex h-14 items-center gap-3 rounded-2xl bg-card px-4 focus-within:ring-2 focus-within:ring-brand">
        <IconSearch size={22} className="shrink-0 text-muted" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          autoFocus={autoFocus}
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-faint"
        />
        {q && (
          <button
            type="button"
            onClick={() => setQ("")}
            aria-label="Clear"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted"
          >
            <IconClose size={18} />
          </button>
        )}
      </label>
      {results.length > 0 && (
        <ul className="mt-2 divide-y divide-line overflow-hidden rounded-2xl bg-card">
          {results.map((s) => (
            <li key={`${s.kind}-${s.name}-${s.lat}`}>
              <button
                type="button"
                onClick={() => onPick(s)}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-card-hover active:scale-100 active:bg-card-hover"
              >
                <SpotIcon kind={s.kind} />
                <span className="min-w-0 flex-1 truncate text-lg font-medium">{s.name}</span>
                <IconChevron size={18} className="shrink-0 text-faint" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Where a bus is right now, in words: "now near Remera", or "waiting at Kimironko". */
function whereIsBus(ix: NetIndex, l: RideLeg, now: number) {
  const v = l.vehicle;
  if (!v) return null;
  const g = l.pattern;
  const along = extrapolate(v, g, now).along;
  let k = 0;
  while (k < g.pattern.dists.length - 1 && g.pattern.dists[k + 1] <= along + 10) k++;
  return { name: ix.net.stops[g.pattern.stops[k]].name, waiting: k === 0 && along <= g.pattern.dists[0] + 10 };
}

/** A calendar event for a planned trip, with a reminder 10 minutes before leaving (works in any calendar app). */
function calendarFile(title: string, details: string, start: number, end: number) {
  const ics = (ms: number) =>
    new Date(ms)
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const esc = (x: string) => x.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//K-connect//Trip//EN",
    "BEGIN:VEVENT",
    `UID:${start}-${Math.random().toString(36).slice(2)}@k-connect`,
    `DTSTAMP:${ics(Date.now())}`,
    `DTSTART:${ics(start)}`,
    `DTEND:${ics(end)}`,
    `SUMMARY:${esc(title)}`,
    `DESCRIPTION:${esc(details)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT10M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
  a.download = "k-connect-trip.ics";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function Step({ dot, children }: { dot: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      <span className="absolute top-9 bottom-0 left-[17px] w-0.5 bg-line" aria-hidden />
      <span className="relative z-[1] flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface ring-1 ring-line">
        {dot}
      </span>
      <div className="min-w-0 flex-1 pt-1">{children}</div>
    </li>
  );
}

/** One journey, step by step, in large plain words. */
function TripCard({
  j,
  now,
  primary,
  planned,
  bookable,
  toName,
}: {
  j: Journey;
  now: number;
  primary: boolean;
  planned: boolean;
  bookable: Set<string>;
  toName: string;
}) {
  const t = useT();
  const ix = useApp((s) => s.net)!;
  const stopName = (i: number) => {
    const s = ix.net.stops[i];
    return s.approx ? t("stop.nearPlace", { place: s.name }) : s.name;
  };
  const rides = j.legs.filter((l): l is RideLeg => l.kind === "ride");
  const firstRide = rides[0];

  return (
    <article className={`rounded-[22px] bg-card p-5 ${primary ? "ring-2 ring-brand" : ""}`}>
      <header className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="footnote font-semibold text-muted">
            {primary ? t("go.best") : rides.map((r) => r.pattern.pattern.ref).join(" + ")}
          </p>
          <p className="text-4xl font-semibold tracking-[-0.03em] tabular">{t("go.total", { min: mins((j.arrive - j.depart) / 1000) })}</p>
          {planned && <p className="mt-1 text-[15px] font-semibold text-brand">{t("when.leaveBy", { time: fmtClock(j.depart) })}</p>}
        </div>
        <div className="text-right">
          <p className="text-[15px] font-semibold">{t("go.arrive", { time: fmtClock(j.arrive) })}</p>
          <p className="text-[15px] text-muted">{j.fare ? t("go.fare", { n: j.fare.toLocaleString("en-US") }) : t("common.fareUnknown")}</p>
        </div>
      </header>
      <ol>
        {j.legs.map((l, i) => {
          if (l.kind === "walk") {
            const next = j.legs[i + 1];
            const toStop = next?.kind === "ride" ? next.pattern.pattern.stops[next.fromK] : null;
            const dest = toStop != null ? ix.net.stops[toStop] : null;
            return (
              <Step key={i} dot={<IconWalk size={20} className="text-muted" />}>
                {dest ? (
                  <>
                    <p className="text-[17px]">
                      {t("go.walkTo", { min: mins(l.seconds) })} <b>{stopName(toStop!)}</b>
                    </p>
                    <p className="footnote mt-0.5 text-muted">
                      {fmtDistance(t, l.meters)} ·{" "}
                      <a
                        href={`https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lon}&travelmode=walking`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-brand"
                      >
                        {t("go.directions")}
                      </a>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[17px]">{t("go.walkEnd", { min: mins(l.seconds) })}</p>
                    <p className="footnote mt-0.5 text-muted">{fmtDistance(t, l.meters)}</p>
                  </>
                )}
              </Step>
            );
          }
          const p = l.pattern.pattern;
          const busSeconds = l.waitSeconds + (l.atStop - now) / 1000;
          const at = whereIsBus(ix, l, now);
          const isFirst = l === firstRide;
          return (
            <Step key={i} dot={<span className="h-3 w-3 rounded-full" style={{ background: l.pattern.route.color }} />}>
              <p className="text-[15px] text-muted">{isFirst ? t("go.takeBus") : t("go.change1")}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <RouteChip route={l.pattern.route} size="lg" />
                <span className="text-[17px] font-semibold">{t("go.toward", { to: p.to })}</span>
              </div>
              <p className="footnote mt-1 text-muted">{t("plan.at", { stop: stopName(p.stops[l.fromK]) })}</p>
              <div className="mt-3 rounded-2xl bg-surface p-3.5">
                {planned ? (
                  <p className="text-[15px]">
                    {l.headway ? t("when.busAround", { n: l.headway, time: fmtClock(l.atStop) }) : t("common.closed")}
                  </p>
                ) : l.vehicle ? (
                  <>
                    <div className="flex flex-col items-start gap-1.5">
                      <span className="flex flex-wrap items-center gap-2">
                        <KindTag v={l.vehicle} />
                        <CrowdBadge c={l.vehicle.crowding} />
                      </span>
                      <span
                        className={`text-xl font-semibold tabular ${l.vehicle.kind === "live" ? "text-live" : l.vehicle.kind === "estimated" ? "text-brand" : "text-demo"}`}
                      >
                        {busSeconds < 60
                          ? t("go.comesNow")
                          : `${l.vehicle.kind === "estimated" ? "~" : ""}${t("go.comesIn", { min: mins(busSeconds) })}`}
                      </span>
                    </div>
                    {at && (
                      <p className="mt-1 text-[15px] text-muted">
                        {at.waiting ? t("go.busWaiting", { place: at.name }) : t("go.busNow", { place: at.name })}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-[15px] text-muted">{l.headway ? t("go.noBusYet", { n: l.headway }) : t("common.closed")}</p>
                )}
              </div>
              <p className="mt-3 text-[15px] text-muted">{t("go.getOffAt")}</p>
              <p className="text-[17px] font-semibold">{stopName(p.stops[l.toK])}</p>
              <p className="footnote text-muted">
                {t("go.rideFor", { n: l.toK - l.fromK, min: mins(l.rideSeconds) })} ·{" "}
                {t("go.fare", { n: rideFare(l.pattern, l.fromK, l.toK).toLocaleString("en-US") })}
              </p>
              {bookable.has(p.ref) && (
                <Link
                  href={`/book?pattern=${p.id}&from=${l.fromK}&to=${l.toK}&at=${Math.round(l.atStop + l.waitSeconds * 1000)}`}
                  className="press mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-4 text-[15px] font-semibold text-brand-ink"
                >
                  <IconTicket size={18} /> {t("book.cta", { n: rideFare(l.pattern, l.fromK, l.toK).toLocaleString("en-US") })}
                </Link>
              )}
            </Step>
          );
        })}
      </ol>
      {primary && firstRide && (
        <div className="mt-5 flex flex-wrap gap-2">
          {planned ? (
            <button
              type="button"
              onClick={() =>
                calendarFile(
                  `K-connect: ${rides.map((r) => r.pattern.pattern.ref).join(" + ")} → ${toName}`,
                  [
                    t("when.leaveBy", { time: fmtClock(j.depart) }),
                    ...rides.map(
                      (r) =>
                        `${r.pattern.pattern.ref} ${t("go.toward", { to: r.pattern.pattern.to })}: ${stopName(r.pattern.pattern.stops[r.fromK])} → ${stopName(r.pattern.pattern.stops[r.toK])}`,
                    ),
                    `${location.origin}/go`,
                  ].join("\n"),
                  j.depart,
                  j.arrive,
                )
              }
              className="press inline-flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-semibold"
            >
              <IconBell size={16} /> {t("when.remind")}
            </button>
          ) : (
            <Link
              href={`/stop/${ix.net.stops[firstRide.pattern.pattern.stops[firstRide.fromK]].id}`}
              className="press inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-semibold"
            >
              {t("go.stopBoard")}
            </Link>
          )}
        </div>
      )}
    </article>
  );
}

/** Leave now, or later today / another day at a chosen time (from the usual timetable). */
function WhenPicker({ at, now, onChange }: { at: number | null; now: number; onChange: (at: number | null) => void }) {
  const t = useT();
  const locale = useLocale();
  const days = Array.from({ length: 7 }, (_, i) => kigaliDay(now + i * 86400000));
  const day = at ? kigaliDay(at) : null;
  const hm = at ? kigaliHM(at) : "07:00";
  const pick = (d: string, time: string) => onChange(kigaliTime(d, time));
  return (
    <div className="mt-3">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={!at}
          className={`h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${!at ? "bg-text text-bg" : "bg-card"}`}
        >
          {t("when.now")}
        </button>
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            onClick={() => pick(d, i === 0 && !at ? kigaliHM(now + 3600000).slice(0, 3) + "00" : hm)}
            aria-pressed={day === d}
            className={`h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${day === d ? "bg-text text-bg" : "bg-card"}`}
          >
            {dayLabel(t, locale, d, now)}
          </button>
        ))}
      </div>
      {at && day && (
        <label className="mt-2 flex h-12 items-center gap-3 rounded-2xl bg-card px-4">
          <IconClock size={20} className="text-muted" />
          <span className="text-[15px] text-muted">{t("when.leaveAt")}</span>
          <input
            type="time"
            value={hm}
            min="05:00"
            max="22:30"
            step={300}
            onChange={(e) => e.target.value && pick(day, e.target.value)}
            className="ml-auto bg-transparent text-lg font-semibold tabular outline-none"
          />
        </label>
      )}
    </div>
  );
}

export default function SimpleTrip() {
  const t = useT();
  const locale = useLocale();
  const recent = useApp((s) => s.recent);
  const tickets = useApp((s) => s.tickets);
  const bookable = useBookable();
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const ix = useApp((s) => s.net);
  const userPos = useApp((s) => s.userPos);
  const locating = useApp((s) => s.locating);
  const denied = useApp((s) => s.locationDenied);
  const { fleet } = useFleet(5000);
  const now = useNow(15000); // minutes refresh every 15 s

  const to = parseLL(params.get("to"));
  const toName = params.get("toName") ?? "";
  const fromParam = params.get("from");
  const from: LngLat | null = fromParam ? parseLL(fromParam) : userPos;
  const fromName = fromParam ? (params.get("fromName") ?? "") : t("plan.myLocation");

  // ask for the location once a destination is chosen (not before: no surprise prompt on arrival)
  useEffect(() => {
    if (to && !fromParam && !userPos) locateUser();
  }, [to?.[0], to?.[1], fromParam, userPos]); // eslint-disable-line react-hooks/exhaustive-deps

  // a trip for later (today or another day) is planned from the usual timetable, without live buses
  const atParam = Number(params.get("at")) || null;
  const planned = !!atParam && atParam > now + 10 * 60000;
  const when = planned ? atParam! : now;
  const timed = fleet.timed;
  const journeys = useMemo(
    () => (ix && from && to ? planTrips(ix, from, to, when, planned ? [] : timed) : []),
    [ix, from?.[0], from?.[1], to?.[0], to?.[1], when, planned, timed.length], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // remember where this phone plans trips to (one tap next time)
  const remember = (s: Spot) => {
    const st = useApp.getState();
    st.set({ recent: [{ name: s.name, lat: s.lat, lon: s.lon }, ...st.recent.filter((r) => r.name !== s.name)].slice(0, 5) });
  };

  const go = (q: Record<string, string | null>) => {
    const u = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(q)) {
      if (v == null) u.delete(k);
      else u.set(k, v);
    }
    router.push(`/go?${u.toString()}`);
  };
  const popular = useMemo(
    () =>
      ix
        ? ix.net.parks
            .map((p) => ({ p, n: ix.patternList.filter((g) => p.stops.includes(g.pattern.stops[0])).length }))
            .sort((a, b) => b.n - a.n)
            .slice(0, 6)
            .map(({ p }) => ({ name: p.name, lat: p.lat, lon: p.lon, kind: "park" as const }))
        : [],
    [ix],
  );
  const mapHref = to
    ? `/plan?to=${params.get("to")}&toName=${encodeURIComponent(toName)}${fromParam ? `&from=${fromParam}&fromName=${encodeURIComponent(fromName)}` : ""}`
    : "/map";
  const closed = bandAt(kigaliSeconds(when)) === "closed";
  const upcomingTickets = tickets.filter((x) => x.at + 30 * 60000 > now).length;

  return (
    <div className="min-h-dvh bg-bg">
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-3 pb-[max(env(safe-area-inset-bottom),24px)]">
        <header className="flex items-center gap-2 py-1">
          <Link href="/" aria-label="K-connect" className="flex items-center gap-2">
            <BrandMark size={34} />
            <span className="headline">K-connect</span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle className="h-10! w-10! text-muted" />
            {tickets.length > 0 && (
              <Link
                href="/tickets"
                aria-label={t("go.myTickets")}
                className="press relative flex h-10 w-10 items-center justify-center rounded-full bg-card"
              >
                <IconTicket size={20} />
                {upcomingTickets > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 rounded-full bg-brand px-1.5 text-[11px] font-bold text-brand-ink">
                    {upcomingTickets}
                  </span>
                )}
              </Link>
            )}
            <Link href={mapHref} className="press inline-flex h-10 items-center gap-1.5 rounded-full bg-card px-3.5 text-sm font-semibold">
              <IconMap size={18} /> {t("start.map")}
            </Link>
          </div>
        </header>

        {!to ? (
          <section className="mt-8">
            <h1 className="title-1">{t("go.title")}</h1>
            <div className="mt-5">
              <SpotPicker
                placeholder={t("go.search")}
                onPick={(s) => {
                  remember(s);
                  go({ to: ll(s), toName: s.name });
                }}
                autoFocus={hydrated && window.innerWidth >= 768}
              />
            </div>
            {hydrated && recent.length > 0 && (
              <>
                <h2 className="footnote mt-8 mb-2 px-1 font-semibold text-muted">{t("go.recent")}</h2>
                <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                  {recent.map((r) => (
                    <li key={r.name}>
                      <button
                        type="button"
                        onClick={() => go({ to: `${r.lat.toFixed(5)},${r.lon.toFixed(5)}`, toName: r.name })}
                        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-card-hover active:scale-100"
                      >
                        <IconClock size={20} className="shrink-0 text-muted" />
                        <span className="min-w-0 flex-1 truncate text-[17px] font-medium">{r.name}</span>
                        <IconChevron size={18} className="shrink-0 text-faint" />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {popular.length > 0 && (
              <>
                <h2 className="footnote mt-8 mb-2 px-1 font-semibold text-muted">{t("go.popular")}</h2>
                <div className="flex flex-wrap gap-2">
                  {popular.map((s) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => {
                        remember(s);
                        go({ to: ll(s), toName: s.name });
                      }}
                      className="h-11 rounded-full bg-card px-4 text-[15px] font-semibold hover:bg-card-hover"
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        ) : (
          <section className="mt-4">
            {/* from → to, each easy to change */}
            <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
              <button
                type="button"
                onClick={() => go({ from: null, fromName: null, pick: "from" })}
                className="flex min-h-14 w-full items-center gap-3 px-4 text-left active:scale-100"
              >
                <span className="h-3 w-3 shrink-0 rounded-full bg-live" />
                <span className="min-w-0 flex-1">
                  <span className="footnote block text-muted">{t("plan.from")}</span>
                  <span className="flex items-center gap-1.5 truncate text-[17px] font-semibold">
                    {!fromParam && <IconLocate size={16} className="text-brand" />}
                    {fromName}
                  </span>
                </span>
                <span className="text-sm font-semibold text-brand">{t("go.change")}</span>
              </button>
              <button
                type="button"
                onClick={() => go({ to: null, toName: null, pick: null })}
                className="flex min-h-14 w-full items-center gap-3 px-4 text-left active:scale-100"
              >
                <span className="h-3 w-3 shrink-0 rounded-full bg-danger" />
                <span className="min-w-0 flex-1">
                  <span className="footnote block text-muted">{t("plan.to")}</span>
                  <span className="block truncate text-[17px] font-semibold">{toName}</span>
                </span>
                <span className="text-sm font-semibold text-brand">{t("go.change")}</span>
              </button>
            </div>
            <WhenPicker at={atParam} now={now} onChange={(v) => go({ at: v ? String(v) : null })} />

            {/* no location yet: ask, or let them say where they are */}
            {!from && (
              <div className="mt-5">
                {locating ? (
                  <p className="px-1 text-[17px] text-muted">{t("home.locating")}</p>
                ) : (
                  <>
                    <p className="mb-3 px-1 text-[15px] text-muted">{t("go.needLocation")}</p>
                    {!denied && (
                      <button
                        type="button"
                        onClick={() => locateUser()}
                        className="press mb-4 inline-flex h-12 items-center gap-2 rounded-full bg-brand px-5 font-semibold text-brand-ink"
                      >
                        <IconLocate size={20} /> {t("go.useLocation")}
                      </button>
                    )}
                    <h2 className="footnote mb-2 px-1 font-semibold text-muted">{t("go.whereNow")}</h2>
                    <SpotPicker placeholder={t("go.search")} onPick={(s) => go({ from: ll(s), fromName: s.name, pick: null })} />
                  </>
                )}
              </div>
            )}
            {from && params.get("pick") === "from" && (
              <div className="mt-5">
                <h2 className="footnote mb-2 px-1 font-semibold text-muted">{t("go.whereNow")}</h2>
                <SpotPicker placeholder={t("go.search")} onPick={(s) => go({ from: ll(s), fromName: s.name, pick: null })} autoFocus />
                {userPos && (
                  <button
                    type="button"
                    onClick={() => go({ from: null, fromName: null, pick: null })}
                    className="mt-3 inline-flex items-center gap-2 text-[15px] font-semibold text-brand"
                  >
                    <IconLocate size={18} /> {t("go.useLocation")}
                  </button>
                )}
              </div>
            )}

            {from && params.get("pick") !== "from" && (
              <div className="mt-5 flex flex-col gap-4">
                {!ix ? (
                  <p className="px-1 text-muted">{t("common.loading")}</p>
                ) : journeys.length === 0 ? (
                  <p className="rounded-2xl bg-card p-5 text-[17px]">{closed ? t("plan.noService") : t("plan.none")}</p>
                ) : (
                  <>
                    {planned && (
                      <p className="rounded-2xl bg-brand-soft p-4 text-[15px]">
                        <b>{t("when.planned", { day: dayLabel(t, locale, kigaliDay(when), now), time: kigaliHM(when) })}</b>
                        <br />
                        <span className="text-muted">{t("when.plannedNote")}</span>
                      </p>
                    )}
                    <TripCard j={journeys[0]} now={when} primary planned={planned} bookable={bookable} toName={toName} />
                    {journeys.length > 1 && (
                      <>
                        <h2 className="footnote mt-2 px-1 font-semibold text-muted">{t("go.others")}</h2>
                        {journeys.slice(1).map((j, i) => (
                          <TripCard key={i} j={j} now={when} primary={false} planned={planned} bookable={bookable} toName={toName} />
                        ))}
                      </>
                    )}
                    <p className="footnote px-1 text-muted">
                      {t("fare.tapOut")} {planned ? "" : `${t("go.selfUpdating")} `}
                      {t("plan.estimate")}
                    </p>
                  </>
                )}
              </div>
            )}
          </section>
        )}

        <footer className="mt-auto pt-10 text-center">
          <Link href={mapHref} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-brand">
            <IconMap size={18} /> {to ? t("go.onMap") : t("go.openMap")}
          </Link>
        </footer>
      </main>
    </div>
  );
}
