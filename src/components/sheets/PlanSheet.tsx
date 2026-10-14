"use client";
// The trip planner on the map: A → B now, or for later today / another day in the next week (from the
// usual timetable, with a calendar reminder), drawn on the map, with "Book a seat" where buses take bookings.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { sliceLine, type LngLat } from "@/core/geo.ts";
import { rideFare } from "@/core/fares.ts";
import { planTrips, type Journey, type Leg } from "@/core/planner.ts";
import { bandAt, kigaliSeconds } from "@/core/service.ts";
import { useFleet, useNow } from "@/lib/fleet.ts";
import { fmtClock, fmtDistance } from "@/lib/format.ts";
import { calendarFile } from "@/lib/calendar.ts";
import { locateUser, useApp, useLocale, useT } from "@/lib/store.ts";
import { kigaliDay, kigaliHM, useBookable } from "@/lib/tickets.ts";
import { dayLabel } from "../BookSeat.tsx";
import { IconBell, IconChevron, IconLocate, IconPlace, IconTicket, IconWalk } from "../icons.tsx";
import WhenPicker from "../WhenPicker.tsx";
import { Card, KindTag, kindText, Muted, RouteChip } from "../ui.tsx";
import { Loading, SheetHeader } from "./common.tsx";

const parseLL = (s: string | null): LngLat | null => {
  const m = s?.match(/^(-?\d+\.?\d*),(-?\d+\.?\d*)$/);
  return m ? [+m[2], +m[1]] : null;
};
const mins = (s: number) => Math.max(1, Math.round(s / 60));

function legSegments(j: Journey): { coords: LngLat[]; color: string; walk: boolean }[] {
  return j.legs.map((l) =>
    l.kind === "walk"
      ? { coords: [l.from, l.to], color: "#455264", walk: true }
      : { coords: sliceLine(l.pattern.line, l.pattern.cum, l.pattern.pattern.dists[l.fromK], l.pattern.pattern.dists[l.toK]), color: l.pattern.route.color, walk: false },
  );
}

function Summary({ j }: { j: Journey }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {j.legs.map((l, i) => (
        <span key={i} className="flex items-center gap-1.5">
          {i > 0 && <IconChevron size={12} className="text-faint" />}
          {l.kind === "walk" ? (
            <span className="flex items-center text-xs font-semibold text-muted">
              <IconWalk size={16} />
              {mins(l.seconds)}
            </span>
          ) : (
            <RouteChip route={l.pattern.route} size="sm" />
          )}
        </span>
      ))}
      <span className="ml-1 text-xs text-muted">{j.rides <= 1 ? t("plan.direct") : t("plan.changes", { n: j.rides - 1 })}</span>
    </div>
  );
}

function Steps({ j, now, planned, bookable }: { j: Journey; now: number; planned: boolean; bookable: Set<string> }) {
  const t = useT();
  const ix = useApp((s) => s.net)!;
  const stopName = (i: number) => {
    const s = ix.net.stops[i];
    return s.approx ? t("stop.nearPlace", { place: s.name }) : s.name;
  };
  const step = (l: Leg, i: number) => {
    if (l.kind === "walk") {
      const next = j.legs[i + 1];
      const where = next?.kind === "ride" ? stopName(next.pattern.pattern.stops[next.fromK]) : null;
      return (
        <li key={i} className="flex gap-3 py-2">
          <IconWalk className="mt-0.5 shrink-0 text-muted" />
          <span className="text-sm">
            {i === j.legs.length - 1
              ? t("plan.walkDest", { min: mins(l.seconds), m: fmtDistance(t, l.meters) })
              : where
                ? t("plan.walkTo", { min: mins(l.seconds), m: fmtDistance(t, l.meters), place: where })
                : t("plan.walkOnly", { min: mins(l.seconds), m: fmtDistance(t, l.meters) })}
          </span>
        </li>
      );
    }
    const p = l.pattern.pattern;
    const busIn = l.vehicle ? mins(l.waitSeconds + (l.atStop - now) / 1000) : null;
    return (
      <li key={i} className="flex gap-3 py-2">
        <RouteChip route={l.pattern.route} size="sm" />
        <div className="min-w-0 text-sm">
          <p className="font-bold">
            {t("plan.take", { ref: p.ref, to: p.to })} <span className="font-normal text-muted">{t("plan.at", { stop: stopName(p.stops[l.fromK]) })}</span>
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-2 text-muted">
            {planned ? (
              <span>{l.headway ? t("when.busAround", { n: l.headway, time: fmtClock(l.atStop) }) : t("common.closed")}</span>
            ) : l.vehicle ? (
              <>
                <KindTag v={l.vehicle} />
                <span className={`font-semibold ${kindText(l.vehicle.kind)}`}>{t("plan.busIn", { min: busIn ?? 0 })}</span>
              </>
            ) : (
              <span>{l.headway ? t("plan.usually", { n: l.headway }) : t("common.closed")}</span>
            )}
          </p>
          <p className="mt-0.5 text-muted">
            {t("plan.ride", { n: l.toK - l.fromK, min: mins(l.rideSeconds) })} · {t("plan.getOff", { stop: stopName(p.stops[l.toK]) })} ·{" "}
            {rideFare(l.pattern, l.fromK, l.toK).toLocaleString("en-US")} RWF
          </p>
          {bookable.has(p.ref) && (
            <Link
              href={`/book?pattern=${p.id}&from=${l.fromK}&to=${l.toK}&at=${Math.round(l.atStop + l.waitSeconds * 1000)}`}
              className="press mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-brand px-3.5 text-sm font-semibold text-brand-ink"
            >
              <IconTicket size={16} /> {t("book.cta", { n: rideFare(l.pattern, l.fromK, l.toK).toLocaleString("en-US") })}
            </Link>
          )}
        </div>
      </li>
    );
  };
  return <ol className="divide-y divide-line">{j.legs.map(step)}</ol>;
}

export default function PlanSheet() {
  const t = useT();
  const locale = useLocale();
  const bookable = useBookable();
  const router = useRouter();
  const params = useSearchParams();
  const ix = useApp((s) => s.net);
  const userPos = useApp((s) => s.userPos);
  const set = useApp((s) => s.set);
  const { fleet } = useFleet(1000);
  const now = useNow(30000); // re-plan every 30 s
  const [open, setOpen] = useState(0);

  const fromParam = params.get("from") ?? "me";
  const from: LngLat | null = fromParam === "me" ? userPos : parseLL(fromParam);
  const to = parseLL(params.get("to"));
  const fromName = fromParam === "me" ? t("plan.myLocation") : (params.get("fromName") ?? "");
  const toName = params.get("toName") ?? "";

  useEffect(() => {
    if (fromParam === "me" && !userPos) locateUser();
  }, [fromParam, userPos]);

  // plan with the buses known right now (live, plus demo in showcase mode); a trip for later is planned
  // from the usual timetable, without live buses
  const atParam = Number(params.get("at")) || null;
  const planned = !!atParam && atParam > now + 10 * 60000;
  const when = planned ? atParam! : now;
  const timed = fleet.timed;
  const journeys = useMemo(
    () => (ix && from && to ? planTrips(ix, from, to, when, planned ? [] : timed) : []),
    [ix, from?.[0], from?.[1], to?.[0], to?.[1], when, planned, timed.length], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const selected = journeys[Math.min(open, journeys.length - 1)];

  useEffect(() => {
    if (!selected) {
      set({ focus: { kind: "plan", key: `none:${from}:${to}`, segments: [], from: from ?? undefined, to: to ?? undefined } });
      return;
    }
    set({
      focus: {
        kind: "plan",
        key: `${selected.legs.map((l) => (l.kind === "ride" ? `${l.pattern.pattern.id}:${l.fromK}-${l.toK}` : "w")).join("|")}:${from}:${to}`,
        segments: legSegments(selected),
        from: from ?? undefined,
        to: to ?? undefined,
      },
    });
  }, [selected, set]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!ix) return <Loading />;

  const pick = (which: "from" | "to") => set({ pickFor: which, searchOpen: true });
  const swap = () => {
    const q = new URLSearchParams(params.toString());
    const f = q.get("from") ?? "me";
    const fn = q.get("fromName");
    q.set("from", q.get("to") ?? "me");
    if (q.get("toName")) q.set("fromName", q.get("toName")!);
    else q.delete("fromName");
    q.set("to", f === "me" ? (userPos ? `${userPos[1].toFixed(5)},${userPos[0].toFixed(5)}` : "") : f);
    if (f === "me") q.set("toName", t("plan.myLocation"));
    else if (fn) q.set("toName", fn);
    router.replace(`/plan?${q.toString()}`);
  };
  const closed = bandAt(kigaliSeconds(when)) === "closed";
  const setWhen = (v: number | null) => {
    const q = new URLSearchParams(params.toString());
    if (v) q.set("at", String(v));
    else q.delete("at");
    router.replace(`/plan?${q.toString()}`);
  };
  const stopName = (i: number) => ix.net.stops[i].name;
  const remind = (j: Journey) => {
    const rides = j.legs.filter((l) => l.kind === "ride");
    calendarFile(
      `K-connect: ${rides.map((r) => r.pattern.pattern.ref).join(" + ")} → ${toName}`,
      [
        t("when.leaveBy", { time: fmtClock(j.depart) }),
        ...rides.map((r) => `${r.pattern.pattern.ref} ${t("go.toward", { to: r.pattern.pattern.to })}: ${stopName(r.pattern.pattern.stops[r.fromK])} → ${stopName(r.pattern.pattern.stops[r.toK])}`),
        `${location.origin}/go`,
      ].join("\n"),
      j.depart,
      j.arrive,
    );
  };

  return (
    <div className="pb-4">
      <SheetHeader title={t("home.planTrip")} />
      <Card className="divide-y divide-line overflow-hidden">
        <button type="button" onClick={() => pick("from")} className="flex min-h-13 w-full items-center gap-3 px-3 py-2.5 text-left">
          <span className="h-3 w-3 shrink-0 rounded-full bg-live" />
          <span className="w-14 shrink-0 text-sm font-semibold text-muted">{t("plan.from")}</span>
          <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate font-semibold">
            {fromParam === "me" && <IconLocate size={16} className="text-brand" />}
            {fromName || "—"}
          </span>
        </button>
        <button type="button" onClick={() => pick("to")} className="flex min-h-13 w-full items-center gap-3 px-3 py-2.5 text-left">
          <span className="h-3 w-3 shrink-0 rounded-full bg-danger" />
          <span className="w-14 shrink-0 text-sm font-semibold text-muted">{t("plan.to")}</span>
          <span className={`min-w-0 flex-1 truncate font-semibold ${toName ? "" : "text-faint"}`}>{toName || t("plan.whereTo")}</span>
        </button>
      </Card>
      {to && (
        <button type="button" onClick={swap} className="mt-2 text-sm font-semibold text-brand">
          ⇅ {t("plan.swap")}
        </button>
      )}
      <WhenPicker at={atParam} now={now} onChange={setWhen} />
      {planned && to && from && journeys.length > 0 && (
        <p className="mt-3 rounded-2xl bg-brand-soft p-3 text-sm">
          <b>{t("when.planned", { day: dayLabel(t, locale, kigaliDay(when), now), time: kigaliHM(when) })}</b>
          <br />
          <span className="text-muted">{t("when.plannedNote")}</span>
        </p>
      )}

      {!to && <Muted className="mt-4 px-1">{t("plan.choose")}</Muted>}
      {to && !from && <Muted className="mt-4 px-1">{t("home.locating")}</Muted>}
      {to && from && journeys.length === 0 && <Muted className="mt-4 px-1">{closed ? t("plan.noService") : t("plan.none")}</Muted>}

      <div className="mt-4 flex flex-col gap-3">
        {journeys.map((j, i) => (
          <Card key={i} className={`overflow-hidden ${i === open ? "ring-2 ring-plan" : ""}`}>
            <button type="button" onClick={() => setOpen(i)} className="flex w-full items-center gap-3 px-3 py-3 text-left">
              <div className="min-w-0 flex-1">
                <Summary j={j} />
                <p className="mt-1.5 text-xs text-muted">
                  {planned && <b className="text-brand">{t("when.leaveBy", { time: fmtClock(j.depart) })} · </b>}
                  {t("plan.arrive", { time: fmtClock(j.arrive) })}
                  {j.fare ? ` · ${j.fare.toLocaleString("en-US")} RWF` : ""}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-2xl font-extrabold tabular">{mins((j.arrive - j.depart) / 1000)}</div>
                <div className="text-xs text-muted">min</div>
              </div>
            </button>
            {i === open && (
              <div className="border-t border-line px-3">
                <Steps j={j} now={when} planned={planned} bookable={bookable} />
                {planned && (
                  <button type="button" onClick={() => remind(j)} className="press mb-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-card px-3.5 text-sm font-semibold">
                    <IconBell size={16} /> {t("when.remind")}
                  </button>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>
      {journeys.length > 0 && (
        <p className="mt-4 flex items-start gap-1.5 px-1 text-xs text-faint">
          <IconPlace size={14} className="mt-px shrink-0" /> {t("fare.tapOut")} {t("plan.estimate")}
        </p>
      )}
    </div>
  );
}
