"use client";
// My trips: trips planned for later (saved by themselves when planned, with a countdown to when to
// leave), routes saved for every day (one tap plans them now), and my places (home, work, favourites).
// All kept on this phone only.
import Link from "next/link";
import type { ReactNode } from "react";
import { useNow } from "@/lib/fleet.ts";
import { fmtClock } from "@/lib/format.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { useApp, useLocale, useT, type SavedTrip } from "@/lib/store.ts";
import { kigaliDay } from "@/lib/tickets.ts";
import { fmtIn, planHref, removePlace, removeTrip } from "@/lib/trips.ts";
import { dayLabel } from "../BookSeat.tsx";
import { IconChevron, IconClose, IconPlus } from "../icons.tsx";
import { RouteChipByRef } from "./HomeParts.tsx";
import { SpotIcon } from "./PlaceSearch.tsx";
import RiderShell from "./RiderShell.tsx";

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mt-7">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="footnote font-semibold text-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-faint hover:bg-card-hover hover:text-text"
    >
      <IconClose size={18} />
    </button>
  );
}

function TripRow({ trip, now }: { trip: SavedTrip; now: number }) {
  const t = useT();
  const locale = useLocale();
  const planned = trip.at != null;
  const leave = trip.leaveBy ?? trip.at ?? 0;
  const left = leave - now;
  const soon = planned && left < 2 * 3600000;
  return (
    <li className="flex items-center gap-1 pr-1">
      <Link href={planHref(planned ? trip : { ...trip, at: null })} className="flex min-w-0 flex-1 flex-col gap-1.5 py-3 pl-4">
        {planned && (
          <span className="flex items-center gap-2 text-[13px] font-semibold">
            <span className="text-muted">
              {dayLabel(t, locale, kigaliDay(trip.at!), now)} ·{" "}
              {trip.mode === "arrive" ? `${t("when.arriveBy")} ${fmtClock(trip.at!)}` : fmtClock(trip.at!)}
            </span>
            <span className={`rounded-full px-2 py-0.5 tabular ${soon ? "bg-brand text-brand-ink" : "bg-surface text-muted"}`}>
              {left <= 0 ? t("trips.leaveNow") : t("trips.leaveIn", { t: fmtIn(left) })}
            </span>
          </span>
        )}
        <span className="truncate text-[17px] font-semibold">
          {trip.fromName || t("plan.myLocation")} → {trip.toName}
        </span>
        {trip.refs.length > 0 && (
          <span className="flex flex-wrap items-center gap-1">
            {trip.refs.map((r, i) => (
              <RouteChipByRef key={i} refName={r} />
            ))}
            {planned && trip.leaveBy && (
              <span className="ml-1 text-[13px] text-muted">{t("when.leaveBy", { time: fmtClock(trip.leaveBy) })}</span>
            )}
          </span>
        )}
      </Link>
      <Remove label={t("trips.remove")} onClick={() => removeTrip(trip.id)} />
    </li>
  );
}

export default function MyTrips() {
  const t = useT();
  const hydrated = useHydrated();
  const now = useNow(30000);
  const trips = useApp((s) => s.trips);
  const places = useApp((s) => s.myPlaces);
  const upcoming = trips.filter((x) => x.at != null && (x.leaveBy ?? x.at) > now - 15 * 60000).sort((a, b) => a.at! - b.at!);
  const routes = trips.filter((x) => x.at == null);
  const ordered = [...places].sort((a, b) => "hwf".indexOf(a.kind[0]) - "hwf".indexOf(b.kind[0]));

  return (
    <RiderShell active="trips">
      <h1 className="title-1 mt-4">{t("trips.title")}</h1>
      {!hydrated ? null : (
        <>
          {upcoming.length === 0 && routes.length === 0 && (
            <p className="mt-4 rounded-2xl bg-card p-4 text-[15px] text-muted">{t("trips.empty")}</p>
          )}
          {upcoming.length > 0 && (
            <Section title={t("trips.upcoming")}>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {upcoming.map((x) => (
                  <TripRow key={x.id} trip={x} now={now} />
                ))}
              </ul>
            </Section>
          )}
          {routes.length > 0 && (
            <Section title={t("trips.routes")}>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {routes.map((x) => (
                  <TripRow key={x.id} trip={x} now={now} />
                ))}
              </ul>
            </Section>
          )}
          <Section
            title={t("trips.places")}
            action={
              <Link href="/go?pick=fav" className="flex items-center gap-1 text-sm font-semibold text-brand">
                <IconPlus size={16} /> {t("places.addFav")}
              </Link>
            }
          >
            {ordered.length === 0 ? (
              <div className="rounded-2xl bg-card p-4">
                <p className="text-[15px] text-muted">{t("trips.noPlaces")}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link
                    href="/go?pick=home"
                    className="press inline-flex h-11 items-center gap-2 rounded-full bg-surface px-4 font-semibold"
                  >
                    <SpotIcon kind="home" size={18} /> {t("places.setHome")}
                  </Link>
                  <Link
                    href="/go?pick=work"
                    className="press inline-flex h-11 items-center gap-2 rounded-full bg-surface px-4 font-semibold"
                  >
                    <SpotIcon kind="work" size={18} /> {t("places.setWork")}
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">
                {ordered.map((p) => (
                  <li key={p.id} className="flex items-center gap-1 pr-1">
                    <Link
                      href={planHref({ toName: p.name, to: [p.lon, p.lat] })}
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-4"
                    >
                      <SpotIcon kind={p.kind} size={20} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[17px] font-semibold">
                          {p.kind === "home" ? t("places.home") : p.kind === "work" ? t("places.work") : p.name}
                        </span>
                        {p.kind !== "fav" && <span className="block truncate text-[13px] text-muted">{p.name}</span>}
                      </span>
                      <IconChevron size={16} className="shrink-0 text-faint" />
                    </Link>
                    {p.kind !== "fav" && (
                      <Link href={`/go?pick=${p.kind}`} className="px-2 text-sm font-semibold text-brand">
                        {t("places.edit")}
                      </Link>
                    )}
                    <Remove label={t("places.remove")} onClick={() => removePlace(p.id)} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </RiderShell>
  );
}
