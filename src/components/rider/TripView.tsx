"use client";
// A planned trip on a phone: the ways to go as a row of cards (fastest first), and the chosen one step by
// step in large plain words — walk here, take this bus (where it is, when it comes, how full), get off
// there — with what you can do with it: save, reminder, alert, share, book a seat.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { extrapolate } from "@/core/eta.ts";
import { rideFare } from "@/core/fares.ts";
import { busTo, type NetIndex } from "@/core/network.ts";
import type { Journey, RideLeg } from "@/core/planner.ts";
import { addAlert, alertSupport } from "@/lib/alerts.ts";
import { calendarFile } from "@/lib/calendar.ts";
import { fmtClock, fmtDistance } from "@/lib/format.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconBell, IconBookmark, IconCalendar, IconChevron, IconShare, IconTicket, IconWalk } from "../icons.tsx";
import { CrowdBadge, KindTag, RouteChip } from "../ui.tsx";

const mins = (s: number) => Math.max(1, Math.round(s / 60));
const ridesOf = (j: Journey) => j.legs.filter((l): l is RideLeg => l.kind === "ride");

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

function useStopName() {
  const t = useT();
  const ix = useApp((s) => s.net)!;
  return (i: number) => {
    const s = ix.net.stops[i];
    return s.approx ? t("stop.nearPlace", { place: s.name }) : s.name;
  };
}

/** The ways to go, side by side: tap one to see it step by step. */
export function OptionStrip({
  journeys,
  selected,
  onSelect,
  planned,
}: {
  journeys: Journey[];
  selected: number;
  onSelect: (i: number) => void;
  planned: boolean;
}) {
  const t = useT();
  if (journeys.length < 2) return null;
  return (
    <div className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label={t("go.options")}>
      {journeys.map((j, i) => {
        const rides = ridesOf(j);
        const on = i === selected;
        return (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onSelect(i)}
            className={`min-w-[148px] shrink-0 snap-start rounded-2xl p-3 text-left transition-colors ${on ? "bg-card ring-2 ring-brand" : "bg-card/60"}`}
          >
            <div className="text-2xl font-semibold tracking-[-0.02em] tabular">
              {t("go.total", { min: mins((j.arrive - j.depart) / 1000) })}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {rides.length ? (
                rides.map((r, k) => (
                  <span key={k} className="flex items-center gap-1">
                    {k > 0 && <IconChevron size={11} className="text-faint" />}
                    <RouteChip route={r.pattern.route} size="sm" />
                  </span>
                ))
              ) : (
                <span className="flex items-center gap-1 text-sm font-semibold text-muted">
                  <IconWalk size={16} /> {t("go.walkOnly")}
                </span>
              )}
            </div>
            <div className="mt-1.5 text-xs text-muted tabular">
              {planned ? `${fmtClock(j.depart)} → ${fmtClock(j.arrive)}` : t("go.arrive", { time: fmtClock(j.arrive) })}
            </div>
          </button>
        );
      })}
    </div>
  );
}

function Step({ dot, children }: { dot: ReactNode; children: ReactNode }) {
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

/** The chosen way: a summary on top, then each step. */
export function TripDetail({ j, now, planned, bookable }: { j: Journey; now: number; planned: boolean; bookable: Set<string> }) {
  const t = useT();
  const ix = useApp((s) => s.net)!;
  const stopName = useStopName();
  const rides = ridesOf(j);
  const firstRide = rides[0];

  return (
    <article className="rounded-[24px] bg-card p-5">
      <header className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="text-[44px] leading-none font-semibold tracking-[-0.035em] tabular">
            {t("go.total", { min: mins((j.arrive - j.depart) / 1000) })}
          </p>
          {rides.length > 0 && (
            <p className="mt-2.5 flex flex-wrap items-center gap-1">
              {rides.map((r, k) => (
                <span key={k} className="flex items-center gap-1">
                  {k > 0 && <IconChevron size={12} className="text-faint" />}
                  <RouteChip route={r.pattern.route} size="sm" />
                </span>
              ))}
            </p>
          )}
          <p className="mt-2 text-[15px] font-semibold text-brand">
            {planned ? t("when.leaveBy", { time: fmtClock(j.depart) }) : t("go.arrive", { time: fmtClock(j.arrive) })}
          </p>
        </div>
        <div className="text-right text-[15px]">
          {planned && <p className="font-semibold">{t("go.arrive", { time: fmtClock(j.arrive) })}</p>}
          <p className="text-muted">{j.fare ? t("go.fare", { n: j.fare.toLocaleString("en-US") }) : t("common.fareUnknown")}</p>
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
          const fare = rideFare(l.pattern, l.fromK, l.toK);
          return (
            <Step key={i} dot={<span className="h-3 w-3 rounded-full" style={{ background: l.pattern.route.color }} />}>
              <p className="text-[15px] text-muted">{l === firstRide ? t("go.takeBus") : t("go.change1")}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <RouteChip route={l.pattern.route} size="lg" />
                <span className="text-[17px] font-semibold">{t("go.toward", { to: l.vehicle ? busTo(ix, l.pattern, l.vehicle) : p.to })}</span>
              </div>
              <p className="footnote mt-1 text-muted">{t("plan.at", { stop: stopName(p.stops[l.fromK]) })}</p>
              <div className="mt-3 rounded-2xl bg-surface p-3.5">
                {planned ? (
                  <p className="text-[15px]">
                    {l.headway ? t("when.busAround", { n: l.headway, time: fmtClock(l.atStop) }) : t("common.closed")}
                  </p>
                ) : l.vehicle ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <KindTag v={l.vehicle} />
                      <CrowdBadge c={l.vehicle.crowding} />
                    </div>
                    <p
                      className={`mt-1.5 text-2xl font-semibold tabular ${l.vehicle.kind === "live" ? "text-live" : l.vehicle.kind === "estimated" ? "text-brand" : "text-demo"}`}
                    >
                      {busSeconds < 60
                        ? t("go.comesNow")
                        : `${l.vehicle.kind === "estimated" ? "~" : ""}${t("go.comesIn", { min: mins(busSeconds) })}`}
                    </p>
                    {at && (
                      <p className="mt-0.5 text-[15px] text-muted">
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
                {t("go.rideFor", { n: l.toK - l.fromK, min: mins(l.rideSeconds) })} · {t("go.fare", { n: fare.toLocaleString("en-US") })}
              </p>
              {bookable.has(p.ref) && (
                <Link
                  href={`/book?pattern=${p.id}&from=${l.fromK}&to=${l.toK}&at=${Math.round(l.atStop + l.waitSeconds * 1000)}`}
                  className="press mt-3 inline-flex h-11 items-center gap-2 rounded-full bg-brand px-4 text-[15px] font-semibold text-brand-ink"
                >
                  <IconTicket size={18} /> {t("book.cta", { n: fare.toLocaleString("en-US") })}
                </Link>
              )}
            </Step>
          );
        })}
      </ol>
      {!planned && firstRide && (
        <Link
          href={`/stop/${ix.net.stops[firstRide.pattern.pattern.stops[firstRide.fromK]].id}`}
          className="press mt-5 inline-flex h-10 items-center rounded-full bg-surface px-4 text-sm font-semibold"
        >
          {t("go.stopBoard")}
        </Link>
      )}
    </article>
  );
}

function Action({
  icon,
  label,
  onClick,
  on,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  on?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      className={`press flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl py-2.5 text-xs font-semibold disabled:opacity-40 ${on ? "bg-brand-soft text-brand" : "bg-card"}`}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}

/** What a rider can do with a plan: save the route, add a reminder (planned), get an alert (now), share it. */
export function TripActions({
  j,
  planned,
  saved,
  onSave,
  toName,
  shareUrl,
}: {
  j: Journey;
  planned: boolean;
  saved: boolean;
  onSave: () => void;
  toName: string;
  shareUrl: string;
}) {
  const t = useT();
  const stopName = useStopName();
  const alerts = useApp((s) => s.alerts);
  const [note, setNote] = useState<string | null>(null);
  const rides = ridesOf(j);
  const first = rides[0];
  const alertOn = !!first && alerts.some((a) => a.patternId === first.pattern.pattern.id && a.k === first.fromK);
  const lines = [
    planned ? t("when.leaveBy", { time: fmtClock(j.depart) }) : t("go.arrive", { time: fmtClock(j.arrive) }),
    ...rides.map(
      (r) =>
        `${r.pattern.pattern.ref} ${t("go.toward", { to: r.pattern.pattern.to })}: ${stopName(r.pattern.pattern.stops[r.fromK])} → ${stopName(r.pattern.pattern.stops[r.toK])}`,
    ),
  ];
  const title = `K-connect: ${rides.map((r) => r.pattern.pattern.ref).join(" + ") || t("go.walkOnly")} → ${toName}`;

  const alert = async () => {
    if (!first) return;
    const sup = alertSupport();
    if (sup !== "ok") return setNote(t(sup === "ios-install" ? "alert.ios" : sup === "denied" ? "alert.denied" : "alert.unsupported"));
    setNote(t("alert.working"));
    const err = await addAlert(first.pattern.pattern.id, first.fromK, 5);
    setNote(err ? t(err) : t("act.alertHint"));
  };
  const share = async () => {
    const text = `${title}\n${lines.join("\n")}`;
    try {
      if (navigator.share) return await navigator.share({ title: t("act.shareTitle"), text, url: shareUrl });
    } catch {
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${shareUrl}`)}`, "_blank", "noopener");
  };

  return (
    <div>
      <div className="flex gap-2">
        <Action
          icon={<IconBookmark size={20} filled={saved} />}
          label={saved ? t("act.saved") : t("act.save")}
          on={saved}
          onClick={onSave}
        />
        {planned ? (
          <Action
            icon={<IconCalendar size={20} />}
            label={t("act.remind")}
            onClick={() => calendarFile(title, [...lines, shareUrl].join("\n"), j.depart, j.arrive)}
          />
        ) : (
          <Action
            icon={<IconBell size={20} />}
            label={alertOn ? t("act.alertOn") : t("act.alert")}
            on={alertOn}
            disabled={!first}
            onClick={alert}
          />
        )}
        <Action icon={<IconShare size={20} />} label={t("act.share")} onClick={share} />
      </div>
      {note && <p className="mt-2 px-1 text-sm text-muted">{note}</p>}
    </div>
  );
}
