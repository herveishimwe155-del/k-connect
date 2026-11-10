"use client";
// Pieces of the trip planner's first screen: my places (home, work, favourites), the next planned trip
// with its countdown, and the buses coming to the nearest stop — no map needed.
import Link from "next/link";
import { useMemo } from "react";
import { stopBoard } from "@/core/board.ts";
import { extrapolate } from "@/core/eta.ts";
import { busTo, nearestStops } from "@/core/network.ts";
import type { Fleet } from "@/lib/fleet.ts";
import { fmtClock, fmtDistance } from "@/lib/format.ts";
import { locateUser, useApp, useLocale, useT, type MyPlace, type SavedTrip } from "@/lib/store.ts";
import { kigaliDay } from "@/lib/tickets.ts";
import { fmtIn, planHref } from "@/lib/trips.ts";
import { dayLabel } from "../BookSeat.tsx";
import { IconChevron, IconHome, IconLocate, IconPlus, IconStar, IconWork } from "../icons.tsx";
import { BoardRowItem } from "../sheets/BoardRows.tsx";
import { RouteChip } from "../ui.tsx";

const chip = "press inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-card px-4 text-[15px] font-semibold";

/** Home, work and favourite places as one-tap shortcuts; empty ones invite the rider to set them. */
export function PlaceShortcuts({ onGo, onSet }: { onGo: (p: MyPlace) => void; onSet: (kind: MyPlace["kind"]) => void }) {
  const t = useT();
  const mine = useApp((s) => s.myPlaces);
  const home = mine.find((p) => p.kind === "home");
  const work = mine.find((p) => p.kind === "work");
  const favs = mine.filter((p) => p.kind === "fav");
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      <button type="button" className={chip} onClick={() => (home ? onGo(home) : onSet("home"))}>
        <IconHome size={18} className="text-brand" /> {home ? t("places.home") : t("places.setHome")}
      </button>
      <button type="button" className={chip} onClick={() => (work ? onGo(work) : onSet("work"))}>
        <IconWork size={18} className="text-brand" /> {work ? t("places.work") : t("places.setWork")}
      </button>
      {favs.map((p) => (
        <button key={p.id} type="button" className={chip} onClick={() => onGo(p)}>
          <IconStar size={18} className="text-brand" /> <span className="max-w-[160px] truncate">{p.name}</span>
        </button>
      ))}
      <button type="button" className={`${chip} text-muted`} onClick={() => onSet("fav")} aria-label={t("places.addFav")}>
        <IconPlus size={18} /> {favs.length ? "" : t("places.addFav")}
      </button>
    </div>
  );
}

/** "Your next trip": the soonest planned trip, with a countdown to when to leave. */
export function NextTrip({ trip, now }: { trip: SavedTrip; now: number }) {
  const t = useT();
  const locale = useLocale();
  const leave = trip.leaveBy ?? trip.at!;
  const left = leave - now;
  return (
    <Link href={planHref(trip)} className="press block rounded-[22px] bg-brand p-4 text-brand-ink">
      <div className="flex items-center justify-between gap-2 text-sm font-semibold opacity-90">
        <span>{t("trips.next")}</span>
        <span>
          {dayLabel(t, locale, kigaliDay(trip.at!), now)} ·{" "}
          {trip.mode === "arrive" ? `${t("when.arriveBy")} ${fmtClock(trip.at!)}` : fmtClock(trip.at!)}
        </span>
      </div>
      <p className="mt-2 truncate text-xl font-semibold tracking-tight">
        {trip.fromName || t("plan.myLocation")} → {trip.toName}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="flex flex-wrap gap-1">
          {trip.refs.map((r, i) => (
            <RouteChipByRef key={i} refName={r} />
          ))}
        </span>
        <span className="rounded-full bg-black/15 px-3 py-1 text-sm font-bold tabular">
          {left <= 0 ? t("trips.leaveNow") : t("trips.leaveIn", { t: fmtIn(left) })}
        </span>
      </div>
    </Link>
  );
}

export function RouteChipByRef({ refName }: { refName: string }) {
  const route = useApp((s) => s.net?.net.routes.find((r) => r.ref === refName));
  return <RouteChip route={route ?? { ref: refName, color: "#888", altCode: null }} size="sm" />;
}

/** Real buses sharing their position right now: easy to find, one tap to see each on the map. */
export function LiveNow({ fleet, now }: { fleet: Fleet; now: number }) {
  const t = useT();
  const ix = useApp((s) => s.net);
  if (!ix || !fleet.live.length) return null;
  return (
    <section className="mt-7">
      <h2 className="footnote mb-2 flex items-center gap-2 px-1 font-semibold text-live">
        <span className="live-dot" /> {t("live.title", { n: fleet.live.length })}
      </h2>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-live-soft">
        {fleet.live.map((v) => {
          const g = ix.patterns.get(v.patternId);
          if (!g) return null;
          const along = extrapolate(v, g, now).along;
          let k = 0;
          while (k < g.pattern.dists.length - 1 && g.pattern.dists[k + 1] <= along + 10) k++;
          return (
            <li key={v.id}>
              <Link href={`/bus/${encodeURIComponent(v.id)}`} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
                <RouteChip route={g.route} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold">→ {busTo(ix, g, v)}</span>
                  <span className="block truncate text-[13px] text-muted">
                    {t("go.busNow", { place: ix.net.stops[g.pattern.stops[k]].name })}
                    {v.plate ? ` · ${v.plate}` : ""}
                  </span>
                </span>
                <span className="text-sm font-semibold text-live">{t("live.see")}</span>
                <IconChevron size={16} className="shrink-0 text-live" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The buses coming to the stops closest to the rider, as on the stop's board. */
export function NearbyNow({ fleet, now }: { fleet: Fleet; now: number }) {
  const t = useT();
  const ix = useApp((s) => s.net);
  const userPos = useApp((s) => s.userPos);
  const locating = useApp((s) => s.locating);
  const denied = useApp((s) => s.locationDenied);
  const near = useMemo(() => (ix && userPos ? nearestStops(ix, userPos, 4, 800) : []), [ix, userPos]);
  // the closest stop that buses actually leave from (not only terminate at)
  const stops = near
    .map((n) => ({ ...n, rows: ix ? stopBoard(ix, n.stop, fleet.timed, now).slice(0, 4) : [] }))
    .filter((n) => n.rows.length)
    .slice(0, 1);

  return (
    <section className="mt-7">
      <h2 className="footnote mb-2 px-1 font-semibold text-muted">{t("near.title")}</h2>
      {!userPos ? (
        <div className="rounded-2xl bg-card p-4">
          {locating ? (
            <p className="text-[15px] text-muted">{t("home.locating")}</p>
          ) : denied ? (
            <p className="text-[15px] text-muted">{t("go.needLocation")}</p>
          ) : (
            <button
              type="button"
              onClick={() => locateUser()}
              className="press inline-flex h-11 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-brand-ink"
            >
              <IconLocate size={18} /> {t("near.show")}
            </button>
          )}
        </div>
      ) : stops.length === 0 ? (
        <p className="rounded-2xl bg-card p-4 text-[15px] text-muted">{t("near.none")}</p>
      ) : (
        stops.map((s) => {
          const stop = ix!.net.stops[s.stop];
          return (
            <div key={s.stop} className="overflow-hidden rounded-2xl bg-card">
              <Link href={`/stop/${stop.id}`} className="flex items-center gap-2 px-4 pt-3 pb-1 text-[15px] font-semibold">
                <span className="min-w-0 flex-1 truncate">{t("near.at", { stop: stop.name, m: fmtDistance(t, s.d) })}</span>
                <IconChevron size={16} className="shrink-0 text-faint" />
              </Link>
              <div className="divide-y divide-line px-1">
                {s.rows.map((r) => (
                  <BoardRowItem key={r.pattern.pattern.id} row={r} />
                ))}
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}
