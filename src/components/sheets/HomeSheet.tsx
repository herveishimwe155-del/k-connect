"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { stopBoard } from "@/core/board.ts";
import type { LngLat } from "@/core/geo.ts";
import { nearestStops } from "@/core/network.ts";
import { useFleet } from "@/lib/fleet.ts";
import { fmtDistance } from "@/lib/format.ts";
import { locateUser, useApp, useT } from "@/lib/store.ts";
import { IconChevron, IconLocate, IconPark, IconRoute, IconStop } from "../icons.tsx";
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
            <Link href={`/stop/${s.id}`} className="flex items-center gap-2 border-b border-line px-3 py-2.5 hover:bg-surface-2">
              <IconStop size={18} className="text-muted" />
              <span className="min-w-0 flex-1 truncate font-bold">{s.approx ? t("stop.nearPlace", { place: s.name }) : s.name}</span>
              <span className="text-xs text-muted tabular">{fmtDistance(t, d)}</span>
              <IconChevron size={16} className="text-faint" />
            </Link>
            <div className="divide-y divide-line">
              {rows.map((r) => (
                <BoardRowItem key={r.pattern.pattern.id} row={r} compact />
              ))}
              {!rows.length && <Muted className="px-3 py-2">{t("stop.nothing")}</Muted>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

export default function HomeSheet() {
  const t = useT();
  const ix = useApp((s) => s.net);
  const userPos = useApp((s) => s.userPos);
  const locating = useApp((s) => s.locating);
  const denied = useApp((s) => s.locationDenied);
  const params = useSearchParams();
  const { fleet } = useFleet(2000);

  const nearParam = params.get("near");
  const nearAt = useMemo<LngLat | null>(() => {
    const m = nearParam?.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/);
    return m ? [+m[2], +m[1]] : null;
  }, [nearParam]);
  useFocus(nearAt ? { kind: "near", at: nearAt } : { kind: "none" });

  // live buses inside each bus park (cheap: a few dozen parks × live buses)
  const parkCounts = (() => {
    if (!ix) return new Map<string, number>();
    const m = new Map<string, number>();
    for (const p of ix.net.parks) m.set(p.id, 0);
    for (const v of fleet.live) {
      for (const p of ix.net.parks) {
        const dx = (v.pos[0] - p.lon) * 111320 * Math.cos((p.lat * Math.PI) / 180);
        const dy = (v.pos[1] - p.lat) * 110540;
        if (Math.hypot(dx, dy) <= p.radius) m.set(p.id, (m.get(p.id) ?? 0) + 1);
      }
    }
    return m;
  })();

  if (!ix) return <Loading />;

  const mainParks = [...ix.net.parks].sort((a, b) => {
    const routesA = ix.patternList.filter((g) => a.stops.includes(g.pattern.stops[0])).length;
    const routesB = ix.patternList.filter((g) => b.stops.includes(g.pattern.stops[0])).length;
    return routesB - routesA;
  });

  return (
    <div className="pb-4">
      <h2 className="px-1 pt-1 text-2xl font-extrabold">{t("home.title")}</h2>
      <button
        type="button"
        onClick={() => {
          useApp.getState().set({ pickFor: "to", searchOpen: true });
        }}
        className="mt-3 flex h-12 w-full items-center gap-2 rounded-2xl bg-brand px-4 text-left font-bold text-brand-ink"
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
            className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand px-4 font-bold text-brand-ink disabled:opacity-70"
          >
            <IconLocate size={18} />
            {locating ? t("home.locating") : t("home.findNearMe")}
          </button>
          {denied && <Muted className="px-1">{t("home.locationDenied")}</Muted>}
        </div>
      )}

      <SectionTitle>{t("home.parks")}</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {mainParks.map((p) => {
          const n = parkCounts.get(p.id) ?? 0;
          return (
            <Link key={p.id} href={`/park/${p.id}`} className="flex min-h-14 items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 hover:bg-surface-2">
              <IconPark size={20} className="shrink-0 text-brand" />
              <span className="min-w-0 flex-1 truncate text-sm font-bold">{p.name}</span>
              {n > 0 && <span className="rounded-full bg-live-soft px-2 text-xs font-bold text-live tabular">{n}</span>}
            </Link>
          );
        })}
      </div>

      <Card className="mt-5 overflow-hidden">
        <RowLink href="/routes">
          <IconRoute className="text-brand" />
          <span className="flex-1 font-bold">{t("home.allRoutes")}</span>
          <span className="text-sm text-muted tabular">{ix.net.routes.length}</span>
          <IconChevron size={16} className="text-faint" />
        </RowLink>
      </Card>

      <p className="mt-6 px-1 text-xs text-faint">{t("about.data")}</p>
    </div>
  );
}
