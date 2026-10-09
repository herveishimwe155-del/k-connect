"use client";
import Link from "next/link";
import { parkBoard } from "@/core/board.ts";
import { demoDepartures } from "@/core/demo-sim.ts";
import { haversine } from "@/core/geo.ts";
import { useFleet } from "@/lib/fleet.ts";
import { fmtClock } from "@/lib/format.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconChevron, IconPark } from "../icons.tsx";
import { Card, DemoTag, KindTag, Minutes, Muted, RouteChip, RowLink, SectionTitle } from "../ui.tsx";
import { departuresPerHour } from "@/lib/service-forecast.ts";
import { kigaliSeconds } from "@/core/service.ts";
import HourBars from "../charts/HourBars.tsx";
import { useParkReport } from "@/lib/park-board.ts";
import { fmtAge } from "@/lib/format.ts";
import { Loading, NotFound, SheetHeader, useFocus } from "./common.tsx";

/** What the park's agent reports: buses waiting per route, the next to leave, and what left in the last hour. */
function AgentBoard({ parkId, now }: { parkId: string; now: number }) {
  const t = useT();
  const ix = useApp((s) => s.net)!;
  const report = useParkReport(parkId);
  if (!report || (!report.board.length && !report.left.length)) return null;
  const newest = report.board.reduce((m, r) => Math.max(m, r.updated), 0);
  return (
    <>
      <SectionTitle right={newest > 0 && <span className="text-xs text-faint normal-case">{t("common.updated", { t: fmtAge(t, now - newest) })}</span>}>
        {t("park.agentBoard")}
      </SectionTitle>
      {report.board.length > 0 && (
        <Card className="divide-y divide-line overflow-hidden">
          {report.board
            .filter((r) => r.waiting > 0 || r.nextAt)
            .map((r) => {
              const g = ix.patterns.get(r.pattern);
              if (!g) return null;
              const nextMin = r.nextAt ? Math.round((r.nextAt - now) / 60000) : null;
              return (
                <RowLink key={r.pattern} href={`/route/${g.pattern.ref}?dir=${g.pattern.id}`}>
                  <RouteChip route={g.route} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">→ {g.pattern.to}</div>
                    {nextMin != null && (
                      <div className="text-xs font-semibold text-brand">{nextMin <= 0 ? t("park.nextNow") : t("park.nextIn", { n: nextMin })}</div>
                    )}
                  </div>
                  <span className="text-sm font-semibold tabular">{t("park.waitingN", { n: r.waiting })}</span>
                </RowLink>
              );
            })}
        </Card>
      )}
      {report.left.length > 0 && (
        <>
          <p className="mt-4 mb-2 px-1 text-xs font-semibold text-muted">{t("park.leftHour")}</p>
          <Card className="divide-y divide-line overflow-hidden">
            {report.left.map((d, i) => {
              const g = ix.patterns.get(d.pattern);
              if (!g) return null;
              return (
                <div key={i} className="flex min-h-12 items-center gap-3 px-3.5 py-2">
                  <RouteChip route={g.route} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">→ {g.pattern.to}</span>
                  {d.plate && <span className="text-xs text-muted">{d.plate}</span>}
                  <span className="text-sm text-muted tabular">{fmtClock(d.at)}</span>
                </div>
              );
            })}
          </Card>
        </>
      )}
    </>
  );
}

export default function ParkSheet({ id }: { id: string }) {
  const t = useT();
  const ix = useApp((s) => s.net);
  const demoMode = useApp((s) => s.demoMode);
  useFocus({ kind: "park", id });
  const { fleet, now } = useFleet(1000);

  if (!ix) return <Loading />;
  const park = ix.parkById.get(id);
  const board = parkBoard(ix, id, fleet.timed, now);
  if (!park || !board) return <NotFound />;

  const demoHere =
    demoMode === "map" ? fleet.demo.filter((v) => haversine(v.pos, [park.lon, park.lat]) <= park.radius).length : 0;

  return (
    <div className="pb-4">
      <SheetHeader icon={<IconPark className="text-brand" />} title={park.name} sub={<span>{t("park.title")}</span>} />

      <Card className="relative flex items-center gap-5 overflow-hidden px-5 py-4">
        <div className="pointer-events-none absolute -top-12 -left-10 h-36 w-36 rounded-full bg-live opacity-20 blur-3xl" aria-hidden />
        <span className={`relative text-[64px] leading-none font-light tracking-tight tabular ${board.hereCount ? "text-live" : "text-faint"}`}>{board.hereCount}</span>
        <div className="relative min-w-0">
          <div className="font-semibold">{t("park.hereNow")}</div>
          {board.hereCount === 0 && <Muted>{t("park.hereNone")}</Muted>}
          {demoHere > 0 && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-demo">
              <DemoTag /> {t("park.demoNote", { n: demoHere })}
            </p>
          )}
        </div>
      </Card>

      {board.here.length > 0 && (
        <Card className="mt-3 divide-y divide-line overflow-hidden">
          {board.here.map(({ pattern: g, vehicles }) => (
            <RowLink key={g.pattern.id} href={`/bus/${encodeURIComponent(vehicles[0].id)}`}>
              <RouteChip route={g.route} />
              <span className="min-w-0 flex-1 truncate font-bold">→ {g.pattern.to}</span>
              <KindTag v={vehicles[0]} />
              <span className="font-extrabold tabular">×{vehicles.length}</span>
            </RowLink>
          ))}
        </Card>
      )}

      <AgentBoard parkId={id} now={now} />

      <SectionTitle>{t("park.arriving")}</SectionTitle>
      {board.arriving.length ? (
        <Card className="divide-y divide-line overflow-hidden">
          {board.arriving.slice(0, 12).map(({ vehicle, pattern: g, seconds }) => (
            <RowLink key={vehicle.id} href={`/bus/${encodeURIComponent(vehicle.id)}`}>
              <RouteChip route={g.route} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">{t("bus.from", { place: g.pattern.from })}</div>
                <div className="mt-0.5">
                  <KindTag v={vehicle} />
                </div>
              </div>
              <Minutes seconds={seconds} kind={vehicle.kind} />
            </RowLink>
          ))}
        </Card>
      ) : (
        <Muted className="px-1">{t("park.nothingArriving")}</Muted>
      )}

      <SectionTitle>{t("park.perHour")}</SectionTitle>
      <Card className="px-4 pt-5 pb-3">
        <HourBars
          points={departuresPerHour(board.departures.map((d) => ({ headway: d.pattern.route.headway })))}
          nowHour={Math.floor(kigaliSeconds(now) / 3600)}
          unit={(n) => t("forecast.buses", { n })}
        />
      </Card>

      <SectionTitle>{t("park.departures")}</SectionTitle>
      <Card className="divide-y divide-line overflow-hidden">
        {board.departures.map(({ pattern: g, headway }) => {
          const demoNext = demoMode === "showcase" ? demoDepartures(g, now, 3) : [];
          return (
            <Link key={g.pattern.id} href={`/route/${g.pattern.ref}?dir=${g.pattern.id}`} className="flex min-h-14 items-center gap-3 px-3 py-2.5 hover:bg-card-hover">
              <RouteChip route={g.route} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-bold">→ {g.pattern.to}</div>
                {demoNext.length > 0 && (
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-demo tabular">
                    <DemoTag /> {demoNext.map(fmtClock).join(" · ")}
                  </div>
                )}
              </div>
              <span className="text-sm font-semibold text-muted tabular">{headway ? t("common.every", { n: headway }) : "—"}</span>
              <IconChevron size={16} className="text-faint" />
            </Link>
          );
        })}
      </Card>
      <p className="mt-4 px-1 text-xs text-faint">
        {t("route.hours")} · {t("route.source")}
      </p>
    </div>
  );
}
