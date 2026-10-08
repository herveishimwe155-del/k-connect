"use client";
// Home panel: today's service at a glance (big "right now" card), where to, stops near me, and bus parks
// as cards with how many buses are on the map there. On phones it also carries the forecast headline.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { stopBoard } from "@/core/board.ts";
import type { LngLat } from "@/core/geo.ts";
import { haversine } from "@/core/geo.ts";
import { nearestStops } from "@/core/network.ts";
import { useFleet } from "@/lib/fleet.ts";
import { fmtDistance } from "@/lib/format.ts";
import { locateUser, useApp, useT } from "@/lib/store.ts";
import ForecastStrip from "../charts/ForecastStrip.tsx";
import { IconChevron, IconClock, IconLocate, IconPark, IconPlace, IconRoute, IconStop } from "../icons.tsx";
import { useGreeting, useIsCinema, useServiceForecast } from "../shell/Chrome.tsx";
import { Card, Muted, RowLink, SectionTitle } from "../ui.tsx";
import { BoardRowItem } from "./BoardRows.tsx";
import { Loading, useFocus } from "./common.tsx";

function NearStops({ at }: { at: LngLat }) {
  const t = useT();
  const ix = useApp((s) => s.net)!;
  const { fleet, now } = useFleet(1000);
  const near = useMemo(() => nearestStops(ix, at, 4, 1200), [ix, at]);
  if (!near.length) return <Muted className="px-1">{t("common.notFound")}</Muted>;
  return (
    <div className="flex flex-col gap-3">
      {near.map(({ stop, d }) => {
        const s = ix.net.stops[stop];
        const rows = stopBoard(ix, stop, fleet.timed, now).slice(0, 3);
        return (
          <Card key={s.id} className="overflow-hidden">
            <Link href={`/stop/${s.id}`} className="flex items-center gap-2 border-b border-line px-3.5 py-3 hover:bg-card-hover">
              <IconStop size={18} className="text-muted" />
              <span className="min-w-0 flex-1 truncate font-semibold">{s.approx ? t("stop.nearPlace", { place: s.name }) : s.name}</span>
              <span className="text-xs text-muted tabular">{fmtDistance(t, d)}</span>
              <IconChevron size={16} className="text-faint" />
            </Link>
            <div className="divide-y divide-line">
              {rows.map((r) => (
                <BoardRowItem key={r.pattern.pattern.id} row={r} compact />
              ))}
              {!rows.length && <Muted className="px-3.5 py-2">{t("stop.nothing")}</Muted>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/** Phones and small screens: the forecast headline lives at the top of the panel. */
function CompactHero() {
  const t = useT();
  const g = useGreeting();
  const f = useServiceForecast();
  if (!g || !f.points.length) return null;
  return (
    <section className="rise mb-4 px-1">
      <div className="text-xs font-medium text-muted">
        {g.greet} · Kigali · {g.date}
      </div>
      <h2 className="mt-1 text-[28px] leading-tight font-medium tracking-tight">{t(`hero.${f.band}.t`)}</h2>
      <p className="mt-1.5 text-sm text-pretty text-muted">{t(`hero.${f.band}.b`, { n: f.wait ?? "—" })}</p>
      <div className="mt-3 rounded-3xl border border-card-line bg-card px-1.5 pt-2.5">
        <div className="flex items-baseline justify-between px-2.5">
          <span className="text-xs font-bold">{t("forecast.title")}</span>
          <span className="text-[11px] text-faint">{t("forecast.note")}</span>
        </div>
        <ForecastStrip points={f.points} nowHour={f.nowHour} className="mt-1" />
      </div>
    </section>
  );
}

/** The big card: like the temperature in a weather app, but buses on the map right now. */
function NowCard() {
  const t = useT();
  const ix = useApp((s) => s.net)!;
  const f = useServiceForecast();
  const total = f.live + f.demo;
  return (
    <section className="rise relative overflow-hidden rounded-[26px] border border-card-line bg-card p-5" style={{ animationDelay: "60ms" }}>
      <div className="pointer-events-none absolute -top-16 -right-14 h-48 w-48 rounded-full bg-brand opacity-25 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-live opacity-15 blur-3xl" aria-hidden />
      <div className="relative flex items-center gap-2 text-sm font-semibold">
        <IconPlace size={18} className="text-brand" />
        {t("now.title")}
      </div>
      <div className="relative mt-2 flex items-end gap-3">
        <span className="text-[76px] leading-none font-light tracking-tighter">{total}</span>
        <span className="mb-2.5 text-sm text-muted">{t("now.buses")}</span>
      </div>
      <dl className="relative mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-sm">
        <div>
          <dt className="flex items-center gap-1.5 text-xs text-muted">
            <span className="live-dot" /> {t("now.live")}
          </dt>
          <dd className="mt-0.5 text-lg font-semibold tabular">{f.live}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-xs text-muted">
            <IconRoute size={14} /> {t("now.routes")}
          </dt>
          <dd className="mt-0.5 text-lg font-semibold tabular">{ix.net.routes.length}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-xs text-muted">
            <IconClock size={14} /> {t("now.wait")}
          </dt>
          <dd className="mt-0.5 text-lg font-semibold tabular">{f.wait ? `~${f.wait} min` : "—"}</dd>
        </div>
      </dl>
    </section>
  );
}

export default function HomeSheet() {
  const t = useT();
  const ix = useApp((s) => s.net);
  const userPos = useApp((s) => s.userPos);
  const locating = useApp((s) => s.locating);
  const denied = useApp((s) => s.locationDenied);
  const params = useSearchParams();
  const cinema = useIsCinema();
  const { fleet } = useFleet(2000);
  const [allParks, setAllParks] = useState(false);

  const nearParam = params.get("near");
  const nearAt = useMemo<LngLat | null>(() => {
    const m = nearParam?.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/);
    return m ? [+m[2], +m[1]] : null;
  }, [nearParam]);
  useFocus(nearAt ? { kind: "near", at: nearAt } : { kind: "none" });

  // bus parks, busiest first (most routes starting there), with buses on the map inside each
  const parks = useMemo(() => {
    if (!ix) return [];
    return ix.net.parks
      .map((p) => ({ p, routes: ix.patternList.filter((g) => p.stops.includes(g.pattern.stops[0])).length }))
      .sort((a, b) => b.routes - a.routes);
  }, [ix]);
  const onMap = (p: { lon: number; lat: number; radius: number }) => fleet.all.filter((v) => haversine(v.pos, [p.lon, p.lat]) <= p.radius).length;

  if (!ix) return <Loading />;

  return (
    <div className="pb-4">
      {!cinema && <CompactHero />}
      <NowCard />

      <button
        type="button"
        onClick={() => useApp.getState().set({ pickFor: "to", searchOpen: true })}
        className="rise mt-3 flex h-13 w-full items-center gap-2.5 rounded-2xl bg-brand px-4 text-left font-bold text-brand-ink shadow-glass transition hover:brightness-110"
        style={{ animationDelay: "120ms" }}
      >
        <IconRoute size={18} /> {t("plan.whereTo")}
      </button>

      {nearAt && (
        <>
          <SectionTitle>{t("home.nearPlace", { place: params.get("name") ?? "" })}</SectionTitle>
          <NearStops at={nearAt} />
        </>
      )}

      <SectionTitle>{t("home.nearMe")}</SectionTitle>
      {userPos ? (
        <NearStops at={userPos} />
      ) : (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={async () => {
              const pos = await locateUser();
              if (pos) useApp.getState().set({ focus: { kind: "near", at: pos } });
            }}
            disabled={locating}
            className="flex h-12 items-center justify-center gap-2 rounded-2xl border border-card-line bg-card px-4 font-semibold text-brand transition hover:bg-card-hover disabled:opacity-70"
          >
            <IconLocate size={18} />
            {locating ? t("home.locating") : t("home.findNearMe")}
          </button>
          {denied && <Muted className="px-1">{t("home.locationDenied")}</Muted>}
        </div>
      )}

      <SectionTitle>{t("home.parks")}</SectionTitle>
      <div className="flex flex-col gap-2.5">
        {parks.slice(0, 3).map(({ p, routes }, i) => (
          <Link
            key={p.id}
            href={`/park/${p.id}`}
            className="rise flex items-center gap-3 rounded-[22px] border border-card-line bg-card px-4 py-3.5 transition hover:-translate-y-0.5 hover:bg-card-hover"
            style={{ animationDelay: `${180 + i * 60}ms` }}
          >
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-muted">{t("park.title")}</div>
              <div className="truncate text-[17px] font-semibold">{p.name}</div>
              <div className="text-xs text-muted">
                {routes} {t("now.routes")} · {t("park.onMap")}
              </div>
            </div>
            <span className="text-[40px] leading-none font-light tracking-tight tabular">{onMap(p)}</span>
            <IconPark size={20} className="text-brand" />
          </Link>
        ))}
      </div>
      <button type="button" onClick={() => setAllParks((x) => !x)} className="mt-2 w-full rounded-2xl px-1 py-2 text-left text-sm font-semibold text-brand">
        {t("park.all")} ({parks.length}) {allParks ? "−" : "+"}
      </button>
      {allParks && (
        <div className="grid grid-cols-2 gap-2">
          {parks.slice(3).map(({ p }) => {
            const n = onMap(p);
            return (
              <Link key={p.id} href={`/park/${p.id}`} className="flex min-h-12 items-center gap-2 rounded-2xl border border-card-line bg-card px-3 py-2 hover:bg-card-hover">
                <IconPark size={18} className="shrink-0 text-brand" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.name}</span>
                {n > 0 && <span className="text-sm font-light tabular">{n}</span>}
              </Link>
            );
          })}
        </div>
      )}

      <Card className="mt-4 overflow-hidden">
        <RowLink href="/routes">
          <IconRoute className="text-brand" />
          <span className="flex-1 font-semibold">{t("home.allRoutes")}</span>
          <span className="text-sm text-muted tabular">{ix.net.routes.length}</span>
          <IconChevron size={16} className="text-faint" />
        </RowLink>
      </Card>

      <p className="mt-6 px-1 text-xs text-faint">{t("about.data")}</p>
    </div>
  );
}
