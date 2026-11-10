"use client";
// "Plan a trip": the rider's home in K-connect, made for phones and for people who don't want a map.
// First screen: where to, when, one-tap places (home, work, favourites), the next planned trip with a
// countdown, the buses coming to the nearest stop, and recent places. After choosing a destination:
// the ways to go side by side and the chosen one step by step, live (where the bus is, minutes, seats)
// or for later (leave at / arrive by, from the usual timetable). Trips planned for later are saved to
// My trips by themselves; routes can be saved for every day. Everything lives in the address, so a plan
// can be shared or reopened.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LngLat } from "@/core/geo.ts";
import { planArriveBy, planTrips } from "@/core/planner.ts";
import { bandAt, kigaliSeconds } from "@/core/service.ts";
import { useFleet, useNow } from "@/lib/fleet.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { locateUser, useApp, useLocale, useT } from "@/lib/store.ts";
import { rememberPlan } from "@/lib/last-plan.ts";
import { kigaliDay, kigaliHM, useBookable } from "@/lib/tickets.ts";
import { isSavedRoute, llParam, removeTrip, savePlace, saveTrip } from "@/lib/trips.ts";
import { dayLabel } from "../BookSeat.tsx";
import { useGreeting } from "../shell/Chrome.tsx";
import { IconBack, IconClock, IconLocate, IconSearch, IconSwap } from "../icons.tsx";
import { LiveNow, NearbyNow, NextTrip, PlaceShortcuts } from "./HomeParts.tsx";
import PlaceSearch, { SpotIcon, type Spot } from "./PlaceSearch.tsx";
import RiderShell from "./RiderShell.tsx";
import { OptionStrip, TripActions, TripDetail } from "./TripView.tsx";
import WhenSheet, { type WhenMode } from "./WhenSheet.tsx";

const parseLL = (s: string | null): LngLat | null => {
  const m = s?.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/);
  return m ? [+m[2], +m[1]] : null;
};
type Pick = "to" | "from" | "home" | "work" | "fav";

export default function GoPage() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const greeting = useGreeting();
  const ix = useApp((s) => s.net);
  const userPos = useApp((s) => s.userPos);
  const locating = useApp((s) => s.locating);
  const denied = useApp((s) => s.locationDenied);
  const recent = useApp((s) => s.recent);
  const trips = useApp((s) => s.trips);
  const announcements = useApp((s) => s.announcements);
  const bookable = useBookable();
  const { fleet } = useFleet(5000);
  const now = useNow(15000); // minutes refresh every 15 s
  const [sel, setSel] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  const to = parseLL(params.get("to"));
  const toName = params.get("toName") ?? "";
  const fromParam = params.get("from");
  const from: LngLat | null = fromParam ? parseLL(fromParam) : userPos;
  const fromName = fromParam ? (params.get("fromName") ?? "") : t("plan.myLocation");
  const pick = params.get("pick") as Pick | null;
  const atParam = Number(params.get("at")) || null;
  const mode: WhenMode = !atParam ? "now" : params.get("by") ? "arrive" : "leave";
  // later today or another day: from the usual timetable, without live buses
  const planned = !!atParam && (mode === "arrive" || atParam > now + 10 * 60000);
  const when = planned ? atParam! : now;

  const go = (q: Record<string, string | null>, replace = false) => {
    const u = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(q)) {
      if (v == null) u.delete(k);
      else u.set(k, v);
    }
    const href = `/go${u.toString() ? `?${u.toString()}` : ""}`;
    if (replace) router.replace(href);
    else router.push(href);
  };

  // leaving for the live map and coming back returns to this exact plan
  useEffect(() => {
    if (!params.get("pick")) rememberPlan(`/go${params.toString() ? `?${params.toString()}` : ""}`);
  }, [params]);

  // ask for the location once a destination is chosen (not before: no surprise prompt on arrival)
  useEffect(() => {
    if (to && !fromParam && !userPos) locateUser();
  }, [to?.[0], to?.[1], fromParam, userPos]); // eslint-disable-line react-hooks/exhaustive-deps

  const timed = fleet.timed;
  const journeys = useMemo(() => {
    if (!ix || !from || !to) return [];
    if (planned && mode === "arrive") return planArriveBy(ix, from, to, atParam!);
    return planTrips(ix, from, to, when, planned ? [] : timed);
  }, [ix, from?.[0], from?.[1], to?.[0], to?.[1], when, planned, mode, timed.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const j = journeys[Math.min(sel, journeys.length - 1)];

  // a trip planned for later is saved to My trips by itself (once per route and time)
  const planKey = planned && to && j ? `${fromParam ?? "me"}|${params.get("to")}|${atParam}|${mode}` : null;
  useEffect(() => {
    if (!planKey || !j || !to) return;
    saveTrip(
      {
        fromName: fromParam ? fromName : "",
        from: fromParam ? from : null,
        toName,
        to,
        at: atParam,
        mode: mode === "arrive" ? "arrive" : "leave",
        refs: [],
        leaveBy: null,
        arrive: null,
        fare: null,
      },
      j,
    );
    const show = setTimeout(() => setToast(t("trips.savedPlanned")), 0);
    const hide = setTimeout(() => setToast(null), 2600);
    return () => {
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, [planKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const savedRoute = hydrated && to ? isSavedRoute(fromParam ? from : null, to) : false;
  const toggleRoute = () => {
    if (!to) return;
    const existing = useApp
      .getState()
      .trips.find((x) => x.at == null && x.toName === toName && (fromParam ? x.fromName === fromName : x.from == null));
    if (existing) removeTrip(existing.id);
    else
      saveTrip(
        {
          fromName: fromParam ? fromName : "",
          from: fromParam ? from : null,
          toName,
          to,
          at: null,
          mode: "leave",
          refs: [],
          leaveBy: null,
          arrive: null,
          fare: null,
        },
        j,
      );
  };

  const remember = (s: { name: string; lat: number; lon: number }) => {
    const st = useApp.getState();
    st.set({ recent: [{ name: s.name, lat: s.lat, lon: s.lon }, ...st.recent.filter((r) => r.name !== s.name)].slice(0, 5) });
  };
  const goTo = (s: { name: string; lat: number; lon: number }) => {
    remember(s);
    setSel(0);
    go({ to: llParam(s), toName: s.name, pick: null });
  };
  const onPicked = (s: Spot) => {
    if (pick === "from") return go({ from: llParam(s), fromName: s.name, pick: null }, true);
    if (pick === "home" || pick === "work" || pick === "fav") {
      savePlace(pick, s);
      return go({ pick: null }, true);
    }
    goTo(s);
  };
  const swap = () => {
    if (!to) return;
    const me = !fromParam;
    if (me && !userPos) return;
    const f = me ? `${userPos![1].toFixed(5)},${userPos![0].toFixed(5)}` : fromParam!;
    go({ from: params.get("to"), fromName: toName, to: f, toName: me ? t("plan.myLocation") : fromName }, true);
  };
  const setWhen = (at: number | null, m: WhenMode) => go({ at: at ? String(at) : null, by: m === "arrive" ? "1" : null }, true);
  const closed = bandAt(kigaliSeconds(when)) === "closed";
  const upcoming = trips.filter((x) => x.at != null && (x.leaveBy ?? x.at) > now - 15 * 60000).sort((a, b) => a.at! - b.at!);
  const shareUrl = hydrated ? location.href : "";
  const popular = useMemo(
    () =>
      ix
        ? ix.net.parks
            .map((p) => ({ p, n: ix.patternList.filter((g) => p.stops.includes(g.pattern.stops[0])).length }))
            .sort((a, b) => b.n - a.n)
            .slice(0, 6)
            .map(({ p }) => ({ name: p.name, lat: p.lat, lon: p.lon }))
        : [],
    [ix],
  );

  // choosing a place, full screen
  if (pick) {
    const title =
      pick === "from"
        ? t("go.whereNow")
        : pick === "home"
          ? t("places.chooseHome")
          : pick === "work"
            ? t("places.chooseWork")
            : pick === "fav"
              ? t("places.chooseFav")
              : t("go.title");
    return (
      <PlaceSearch
        title={title}
        onPick={onPicked}
        onClose={() => router.back()}
        onMyLocation={
          pick === "from"
            ? () => {
                if (!userPos) locateUser();
                go({ from: null, fromName: null, pick: null }, true);
              }
            : undefined
        }
      />
    );
  }

  // the first screen
  if (!to) {
    return (
      <RiderShell active="plan">
        {hydrated && announcements.length > 0 && (
          <p className="mt-2 rounded-2xl bg-demo-soft px-4 py-3 text-sm font-semibold text-demo">
            {announcements.map((a) => a[locale] || a.en).join(" • ")}
          </p>
        )}
        <section className="mt-4">
          <p className="text-[15px] font-semibold text-muted">{greeting?.greet ?? " "}</p>
          <h1 className="title-1 mt-0.5">{t("plan.whereTo")}</h1>
          <button
            type="button"
            onClick={() => go({ pick: "to" })}
            className="press mt-4 flex h-14 w-full items-center gap-3 rounded-2xl bg-card px-4 text-left shadow-sm"
          >
            <IconSearch size={22} className="shrink-0 text-muted" />
            <span className="text-lg text-faint">{t("go.search")}</span>
          </button>
          <div className="mt-3 flex items-center gap-2">
            <WhenSheet at={atParam} mode={mode} now={now} onChange={setWhen} />
          </div>
          <div className="mt-4">{hydrated && <PlaceShortcuts onGo={goTo} onSet={(k) => go({ pick: k })} />}</div>
        </section>

        {hydrated && upcoming[0] && (
          <section className="mt-7">
            <NextTrip trip={upcoming[0]} now={now} />
          </section>
        )}

        <LiveNow fleet={fleet} now={now} />
        <NearbyNow fleet={fleet} now={now} />

        {hydrated && recent.length > 0 && (
          <section className="mt-7">
            <h2 className="footnote mb-2 px-1 font-semibold text-muted">{t("go.recent")}</h2>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
              {recent.slice(0, 4).map((r) => (
                <li key={r.name}>
                  <button
                    type="button"
                    onClick={() => goTo(r)}
                    className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-card-hover active:scale-100"
                  >
                    <SpotIcon kind="recent" size={20} />
                    <span className="min-w-0 flex-1 truncate text-[17px] font-medium">{r.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {ix && (
          <section className="mt-7">
            <h2 className="footnote mb-2 px-1 font-semibold text-muted">{t("go.popular")}</h2>
            <div className="flex flex-wrap gap-2">
              {popular.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  onClick={() => goTo(p)}
                  className="press h-11 rounded-full bg-card px-4 text-[15px] font-semibold"
                >
                  {p.name}
                </button>
              ))}
            </div>
          </section>
        )}
      </RiderShell>
    );
  }

  // a destination is chosen: the plan
  return (
    <RiderShell
      active="plan"
      top={
        <header className="flex h-12 items-center gap-2">
          <button
            type="button"
            onClick={() => go({ to: null, toName: null, from: null, fromName: null })}
            aria-label={t("common.back")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-card"
          >
            <IconBack size={20} />
          </button>
          <h1 className="headline">{t("home.planTrip")}</h1>
        </header>
      }
    >
      {/* from → to, each easy to change, and swap */}
      <div className="relative mt-2 rounded-2xl bg-card">
        <button
          type="button"
          onClick={() => go({ pick: "from" })}
          className="flex min-h-14 w-full items-center gap-3 pr-14 pl-4 text-left active:scale-100"
        >
          <span className="h-3 w-3 shrink-0 rounded-full bg-live" />
          <span className="min-w-0 flex-1">
            <span className="footnote block text-muted">{t("plan.from")}</span>
            <span className="flex items-center gap-1.5 truncate text-[17px] font-semibold">
              {!fromParam && <IconLocate size={16} className="shrink-0 text-brand" />}
              <span className="truncate">{fromName}</span>
            </span>
          </span>
        </button>
        <div className="mr-16 ml-10 h-px bg-line" />
        <button
          type="button"
          onClick={() => go({ pick: "to" })}
          className="flex min-h-14 w-full items-center gap-3 pr-14 pl-4 text-left active:scale-100"
        >
          <span className="h-3 w-3 shrink-0 rounded-full bg-danger" />
          <span className="min-w-0 flex-1">
            <span className="footnote block text-muted">{t("plan.to")}</span>
            <span className="block truncate text-[17px] font-semibold">{toName}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={swap}
          aria-label={t("plan.swap")}
          className="absolute top-1/2 right-3 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-muted"
        >
          <IconSwap size={20} />
        </button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <WhenSheet at={atParam} mode={mode} now={now} onChange={setWhen} />
      </div>

      {!from ? (
        <div className="mt-5 rounded-2xl bg-card p-4">
          {locating ? (
            <p className="text-[17px] text-muted">{t("home.locating")}</p>
          ) : (
            <>
              <p className="text-[15px] text-muted">{t("go.needLocation")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {!denied && (
                  <button
                    type="button"
                    onClick={() => locateUser()}
                    className="press inline-flex h-11 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-brand-ink"
                  >
                    <IconLocate size={18} /> {t("go.useLocation")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => go({ pick: "from" })}
                  className="press inline-flex h-11 items-center rounded-full bg-surface px-4 font-semibold"
                >
                  {t("go.whereNow")}
                </button>
              </div>
            </>
          )}
        </div>
      ) : !ix ? (
        <p className="mt-5 px-1 text-muted">{t("common.loading")}</p>
      ) : !j ? (
        <p className="mt-5 rounded-2xl bg-card p-5 text-[17px]">{closed ? t("plan.noService") : t("plan.none")}</p>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {planned && (
            <p className="flex items-start gap-2 rounded-2xl bg-brand-soft p-3.5 text-[15px]">
              <IconClock size={18} className="mt-0.5 shrink-0 text-brand" />
              <span>
                {mode === "arrive"
                  ? t("when.arriveNote", { time: kigaliHM(atParam!) })
                  : `${t("when.planned", { day: dayLabel(t, locale, kigaliDay(when), now), time: kigaliHM(when) })}. ${t("when.plannedNote")}`}
              </span>
            </p>
          )}
          <OptionStrip journeys={journeys} selected={Math.min(sel, journeys.length - 1)} onSelect={setSel} planned={planned} />
          <TripDetail j={j} now={when} planned={planned} bookable={bookable} />
          <TripActions j={j} planned={planned} saved={savedRoute} onSave={toggleRoute} toName={toName} shareUrl={shareUrl} />
          <p className="footnote px-1 text-muted">
            {t("fare.tapOut")} {planned ? "" : `${t("go.selfUpdating")} `}
            {t("plan.estimate")}
          </p>
        </div>
      )}

      {toast && (
        <div role="status" className="rise fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 flex justify-center px-4">
          <p className="rounded-full bg-text px-4 py-2.5 text-sm font-semibold text-bg shadow-lg">{toast}</p>
        </div>
      )}
    </RiderShell>
  );
}
