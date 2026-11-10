"use client";
import { routeFareRange } from "@/core/fares.ts";
import Link from "next/link";
import { useState } from "react";
import { etaSeconds, extrapolate, nextStopIndex } from "@/core/eta.ts";
import { busTo } from "@/core/network.ts";
import { lastStopK } from "@/core/vehicles.ts";
import { useFleet } from "@/lib/fleet.ts";
import { fmtAge, fmtClock, fmtEta, fmtFareRange } from "@/lib/format.ts";
import { startRide } from "@/lib/ride.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconShare } from "../icons.tsx";
import { Card, CrowdBadge, KindTag, kindText, Muted, RouteChip, SectionTitle } from "../ui.tsx";
import TripProgress from "../charts/TripProgress.tsx";
import { Loading, SheetHeader, useFocus } from "./common.tsx";
import ReportProblem from "./ReportProblem.tsx";

export default function BusSheet({ id }: { id: string }) {
  const t = useT();
  const ix = useApp((s) => s.net);
  const follow = useApp((s) => s.follow);
  const ride = useApp((s) => s.ride);
  const set = useApp((s) => s.set);
  const { fleet, now } = useFleet(1000);
  const [showPassed, setShowPassed] = useState(false);
  const v = fleet.all.find((x) => x.id === id);
  useFocus({ kind: "bus", id, patternId: v?.patternId });

  if (!ix) return <Loading />;
  const g = v ? ix.patterns.get(v.patternId) : undefined;
  if (!v || !g) {
    return (
      <div className="pb-4">
        <SheetHeader title={t("common.notFound")} />
        <Muted className="px-1">{t("bus.gone")}</Muted>
      </div>
    );
  }

  const p = g.pattern;
  const along = extrapolate(v, g, now).along;
  // where this bus really goes: the driver may have said it stops before the end of the route
  const to = busTo(ix, g, v);
  const lastK = lastStopK(v, p.stops.length);
  const early = lastK < p.stops.length - 1;
  const nextK = nextStopIndex(g, along);
  const waiting = v.status === "layover" && v.departs && v.departs > now;
  const following = follow === v.id;

  const share = async () => {
    const url = window.location.href;
    const text = `${p.ref} → ${p.to} · K-connect`;
    try {
      if (navigator.share) await navigator.share({ title: "K-connect", text, url });
      else window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank");
    } catch {}
  };

  return (
    <div className="pb-4">
      <SheetHeader
        icon={<RouteChip route={g.route} size="lg" />}
        title={t("bus.towards", { place: to })}
        sub={
          <>
            <span>{t("bus.from", { place: p.from })}</span>
            <KindTag v={v} />
            <CrowdBadge c={v.crowding} />
            {/* the number plate, so a rider or the owner can tell which bus this is */}
            {v.plate && <span className="rounded-md border border-line px-1.5 font-mono text-xs font-semibold tracking-wide">{v.plate}</span>}
          </>
        }
      />

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => set({ follow: following ? null : v.id })}
          aria-pressed={following}
          className={`h-11 flex-1 rounded-2xl text-sm font-bold ${following ? "bg-brand text-brand-ink" : "border border-line bg-card"}`}
        >
          {following ? t("common.following") : t("common.follow")}
        </button>
        <button type="button" onClick={share} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-2xl border border-line bg-card text-sm font-bold">
          <IconShare size={18} /> {t("common.share")}
        </button>
      </div>

      {!ride && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => startRide(v.patternId, v.kind === "live" ? v.id : undefined)}
            className="h-11 w-full rounded-2xl bg-live text-sm font-extrabold text-white"
          >
            {t("bus.imOnIt")}
          </button>
          <p className="mt-1.5 px-1 text-xs text-faint">{t("ride.privacy")}</p>
        </div>
      )}

      {early && <p className="mt-3 rounded-2xl bg-demo-soft px-4 py-3 text-sm font-semibold text-demo">{t("bus.stopsEarly", { place: to, end: p.to })}</p>}

      <SectionTitle>{t("bus.progress")}</SectionTitle>
      <Card className="px-5 py-4">
        <TripProgress
          g={g}
          along={along}
          live={v.kind === "live"}
          to={to}
          endDist={early ? p.dists[lastK] : undefined}
          label={(() => {
            const eta = etaSeconds(v, g, lastK, now);
            return eta != null && eta > 0 ? t("bus.toEnd", { min: Math.max(1, Math.round(eta / 60)), place: to }) : undefined;
          })()}
        />
      </Card>

      <Card className="mt-3 px-3.5 py-3 text-sm">
        {v.kind === "demo" ? (
          <p className="text-muted">{t("bus.simulated")}</p>
        ) : v.kind === "estimated" ? (
          <p className="text-muted">{t("bus.estimatedNote", { place: p.from, time: v.departs ? fmtClock(v.departs) : "—" })}</p>
        ) : (
          <p className="text-muted">
            {t("common.updated", { t: fmtAge(t, now - v.updatedAt) })}
            {v.source && (
              <>
                {" · "}
                {t("bus.sharedBy", { who: v.source === "conductor" ? t("bus.byConductor") : t("bus.byPassengers", { n: v.riders ?? 1 }) })}
              </>
            )}
          </p>
        )}
        {waiting && <p className="mt-1 font-semibold">{t("bus.leavesIn", { n: Math.max(0, Math.round((v.departs! - now) / 60000)) })}</p>}
        <p className="mt-1 text-muted">
          {t("common.fare")}: <span className="font-semibold text-text">{fmtFareRange(t, routeFareRange(ix.patternList.filter((x) => x.pattern.ref === g.pattern.ref)))}</span>
        </p>
      </Card>

      <SectionTitle
        right={
          nextK > 0 && (
            <button type="button" className="text-xs font-semibold text-brand" onClick={() => setShowPassed((x) => !x)}>
              {showPassed ? "−" : "+"} {nextK}
            </button>
          )
        }
      >
        {t("bus.nextStops")}
      </SectionTitle>
      <ol className="relative ml-2">
        {p.stops.map((si, k) => {
          if (k < nextK && !showPassed) return null;
          if (k > lastK) return null; // after the stop where this bus stops
          const s = ix.net.stops[si];
          const passed = k < nextK;
          const eta = passed ? null : etaSeconds(v, g, k, now);
          return (
            <li key={`${si}-${k}`} className="relative flex min-h-11 items-center gap-3 pl-6">
              <span className="absolute top-0 bottom-0 left-[7px] w-1 rounded" style={{ background: passed ? "var(--border)" : g.route.color }} />
              <span
                className="absolute left-0 h-[18px] w-[18px] rounded-full border-4 bg-card"
                style={{ borderColor: passed ? "var(--border)" : g.route.color }}
              />
              <Link href={`/stop/${s.id}`} className={`min-w-0 flex-1 truncate py-2 ${passed ? "text-faint" : "font-semibold"}`}>
                {s.approx ? t("stop.nearPlace", { place: s.name }) : s.name}
              </Link>
              {eta != null && (
                <span className="shrink-0 text-right">
                  <span className={`block text-sm font-extrabold tabular ${kindText(v.kind)}`}>
                    {v.kind === "estimated" ? "~" : ""}
                    {fmtEta(t, eta)}
                  </span>
                  <span className="block text-[11px] text-faint tabular">{fmtClock(now + eta * 1000)}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <ReportProblem on="bus" about={{ bus: id, pattern: p.id }} />

      <p className="mt-3 px-1 text-xs text-faint">
        <Link href={`/route/${p.ref}?dir=${p.id}`} className="underline">
          {t("route.title", { ref: p.ref })}
        </Link>
        {" · "}
        {g.route.operator}
      </p>
    </div>
  );
}
