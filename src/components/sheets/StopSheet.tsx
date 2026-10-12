"use client";
import Link from "next/link";
import { stopBoard } from "@/core/board.ts";
import { siblingStops } from "@/core/network.ts";
import { useFleet } from "@/lib/fleet.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconPark, IconStop, IconUmbrella } from "../icons.tsx";
import { Card, Muted, RouteChip, SectionTitle } from "../ui.tsx";
import ArrivalsTimeline from "../charts/ArrivalsTimeline.tsx";
import AlertBox from "./AlertBox.tsx";
import { BoardRowItem } from "./BoardRows.tsx";
import { Loading, NotFound, SheetHeader, useFocus } from "./common.tsx";
import ReportProblem from "./ReportProblem.tsx";

export default function StopSheet({ id }: { id: string }) {
  const t = useT();
  const ix = useApp((s) => s.net);
  const idx = ix?.stopById.get(id);
  useFocus(idx != null ? { kind: "stop", stop: idx } : null);
  const { fleet, now } = useFleet(1000);

  if (!ix) return <Loading />;
  if (idx == null) return <NotFound />;

  const stop = ix.net.stops[idx];
  const rows = stopBoard(ix, idx, fleet.timed, now);
  const routes = [...new Map(ix.servesStop[idx].map((s) => [s.pattern.route.ref, s.pattern.route])).values()].sort((a, b) =>
    a.ref.localeCompare(b.ref, "en", { numeric: true }),
  );
  const parkId = ix.parkOfStop[idx];
  const park = parkId ? ix.parkById.get(parkId) : null;
  const siblings = siblingStops(ix, idx);

  return (
    <div className="pb-4">
      <SheetHeader
        icon={<IconStop className="text-muted" />}
        title={stop.approx ? t("stop.nearPlace", { place: stop.name }) : stop.name}
        sub={
          <>
            <span>{t("stop.title")}</span>
            {stop.shelter && (
              <span className="inline-flex items-center gap-1">
                <IconUmbrella size={14} /> {t("stop.shelter")}
              </span>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-1.5 px-1">
        {routes.map((r) => (
          <Link key={r.ref} href={`/route/${r.ref}`}>
            <RouteChip route={r} size="sm" />
          </Link>
        ))}
      </div>

      {park && (
        <Link href={`/park/${park.id}`} className="mt-3 flex items-center gap-2 rounded-2xl bg-brand-soft px-3 py-2.5 text-sm font-semibold text-brand">
          <IconPark size={18} /> {t("stop.atPark", { park: park.name })}
        </Link>
      )}

      {rows.length > 0 && (
        <>
          <SectionTitle>{t("stop.timeline")}</SectionTitle>
          <Card className="px-4 pt-4 pb-2">
            <ArrivalsTimeline rows={rows} />
          </Card>
        </>
      )}

      <SectionTitle>{t("stop.next")}</SectionTitle>
      {rows.length ? (
        <Card className="divide-y divide-line overflow-hidden">
          {rows.map((r) => (
            <BoardRowItem key={r.pattern.pattern.id} row={r} />
          ))}
        </Card>
      ) : (
        <Muted className="px-1">{t("stop.nothing")}</Muted>
      )}

      {rows.length > 0 && <AlertBox rows={rows} />}

      {siblings.length > 0 && (
        <Link href={`/stop/${ix.net.stops[siblings[0]].id}`} className="mt-3 block px-1 text-sm font-semibold text-brand underline">
          {t("stop.otherSide")}
        </Link>
      )}

      <ReportProblem on="stop" about={{ stop: id }} />

      <p className="mt-4 px-1 text-xs text-faint">{t("route.source")}</p>
    </div>
  );
}
