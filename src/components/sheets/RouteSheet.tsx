"use client";
import { routeFareRange } from "@/core/fares.ts";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { extrapolate } from "@/core/eta.ts";
import { bandAt, headwayMin, kigaliSeconds } from "@/core/service.ts";
import type { Vehicle } from "@/core/vehicles.ts";
import { useFleet } from "@/lib/fleet.ts";
import { fmtFareRange } from "@/lib/format.ts";
import { startRide } from "@/lib/ride.ts";
import { useApp, useT } from "@/lib/store.ts";
import { Card, Muted, RouteChip, SectionTitle } from "../ui.tsx";
import { departuresPerHour } from "@/lib/service-forecast.ts";
import HourBars from "../charts/HourBars.tsx";
import { Loading, NotFound, SheetHeader, useFocus } from "./common.tsx";
import ReportProblem from "./ReportProblem.tsx";

export default function RouteSheet({ refId }: { refId: string }) {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const ix = useApp((s) => s.net);
  const ride = useApp((s) => s.ride);
  const route = ix?.routes.get(refId);
  const dir = params.get("dir");
  const pid = route?.patterns.includes(dir ?? "") ? dir! : route?.patterns[0];
  useFocus(route ? { kind: "route", ref: route.ref, patternId: pid } : null);
  const { fleet, now } = useFleet(1000);

  if (!ix) return <Loading />;
  if (!route || !pid) return <NotFound />;
  const g = ix.patterns.get(pid)!;
  const p = g.pattern;
  const hw = headwayMin(route.headway, bandAt(kigaliSeconds(now)));

  // place each bus on this direction just before the next stop it will reach
  const onRoute = fleet.all.filter((v) => v.patternId === pid);
  const before = new Map<number, Vehicle[]>();
  for (const v of onRoute) {
    const along = extrapolate(v, g, now).along;
    let k = p.dists.findIndex((d) => d >= along - 5);
    if (k < 0) k = p.stops.length - 1;
    before.set(k, [...(before.get(k) ?? []), v]);
  }

  return (
    <div className="pb-4">
      <SheetHeader
        icon={<RouteChip route={route} size="lg" />}
        title={route.name}
        sub={
          <>
            <span>{route.operator}</span>
            <span>·</span>
            <span>{fmtFareRange(t, routeFareRange(ix.patternList.filter((g) => g.pattern.ref === route.ref)))}</span>
            {route.altCode && <span>· {t("route.altCode", { code: route.altCode })}</span>}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-2">
        {route.patterns.map((id) => {
          const pg = ix.patterns.get(id)!;
          const active = id === pid;
          return (
            <button
              key={id}
              type="button"
              onClick={() => router.replace(`/route/${route.ref}?dir=${id}`, { scroll: false })}
              aria-pressed={active}
              className={`flex h-11 items-center gap-2 rounded-2xl border px-3 text-left text-sm font-bold ${active ? "border-brand bg-brand-soft text-brand" : "border-line"}`}
            >
              <span className="truncate">
                {pg.pattern.from} → {pg.pattern.to}
              </span>
            </button>
          );
        })}
      </div>

      <Card className="relative mt-3 overflow-hidden px-5 py-4">
        <div className="relative flex items-end gap-3">
          <span className="text-[56px] leading-none font-semibold tracking-[-0.03em] tabular">{onRoute.length}</span>
          <span className="mb-1.5 text-sm text-muted">{t("route.onLineNow")}</span>
        </div>
        <p className="relative mt-2 text-sm font-semibold">{hw ? t("route.frequencyNow", { n: hw }) : t("common.closed")}</p>
        <p className="relative text-sm text-muted">
          {t("route.stops", { n: p.stops.length })} · {(p.length / 1000).toFixed(1)} km
        </p>
      </Card>

      <SectionTitle>{t("route.byHour")}</SectionTitle>
      <Card className="px-4 pt-5 pb-3">
        <HourBars points={departuresPerHour([{ headway: route.headway }])} nowHour={Math.floor(kigaliSeconds(now) / 3600)} unit={(n) => t("forecast.buses", { n })} />
      </Card>

      {!ride && (
        <button type="button" onClick={() => startRide(p.id)} className="mt-3 h-11 w-full rounded-2xl border-2 border-live text-sm font-extrabold text-live">
          {t("ride.startRoute", { ref: p.ref, to: p.to })}
        </button>
      )}

      <SectionTitle>{t("route.direction")}: {p.to}</SectionTitle>
      <ol className="relative ml-2">
        {p.stops.map((si, k) => {
          const s = ix.net.stops[si];
          const buses = before.get(k) ?? [];
          return (
            <li key={`${si}-${k}`}>
              {buses.map((v) => (
                <Link
                  key={v.id}
                  href={`/bus/${encodeURIComponent(v.id)}`}
                  className="relative ml-6 flex items-center gap-2 py-1 pl-1 text-xs font-bold"
                >
                  <span className="absolute top-0 bottom-0 -left-[17px] w-1 rounded" style={{ background: g.route.color }} />
                  <span
                    className={`rounded-full px-2 py-0.5 ${v.kind === "demo" ? "border border-dashed bg-card" : "text-white"} ${v.kind === "estimated" ? "border border-dashed border-white/80" : ""}`}
                    style={v.kind === "demo" ? { borderColor: g.route.color, color: g.route.color } : { background: g.route.color, opacity: v.kind === "estimated" ? 0.8 : 1 }}
                  >
                    {p.ref} {v.kind === "live" ? t("tag.live") : v.kind === "estimated" ? `≈ ${t("tag.estimated")}` : t("tag.demo")}
                  </span>
                </Link>
              ))}
              <div className="relative flex min-h-10 items-center pl-6">
                <span className="absolute top-0 bottom-0 left-[7px] w-1 rounded" style={{ background: g.route.color }} />
                <span className="absolute left-0 h-[18px] w-[18px] rounded-full border-4 bg-card" style={{ borderColor: g.route.color }} />
                <Link href={`/stop/${s.id}`} className="min-w-0 flex-1 truncate py-2 font-semibold">
                  {s.approx ? t("stop.nearPlace", { place: s.name }) : s.name}
                </Link>
              </div>
            </li>
          );
        })}
      </ol>

      <ReportProblem on="route" about={{ pattern: g.pattern.id }} />

      <Muted className="mt-4 px-1 text-xs">
        {t("route.hours")} · {t("route.source")}
      </Muted>
    </div>
  );
}
