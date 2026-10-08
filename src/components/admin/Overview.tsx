"use client";
import type { ReactNode } from "react";
import { useApp } from "@/lib/store.ts";
import { RouteChip } from "../ui.tsx";
import { DailyColumns, RankedBars } from "./Charts.tsx";
import { ago, fmtInt, fmtMinutes, Panel, type Stats } from "./shared.tsx";

function Tile({ label, value, note, onClick }: { label: string; value: ReactNode; note?: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <div className="text-sm font-semibold text-muted">{label}</div>
      <div className="mt-1 text-4xl font-light tracking-tight">{value}</div>
      {note && <div className="mt-1 text-xs text-muted">{note}</div>}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="glass rounded-[22px] p-4 text-left transition hover:-translate-y-0.5 hover:border-brand">
      {body}
    </button>
  ) : (
    <div className="glass rounded-[22px] p-4">{body}</div>
  );
}

export default function OverviewPanel({ stats, onInbox }: { stats: Stats | null; onInbox: () => void }) {
  const ix = useApp((s) => s.net);
  if (!stats) return <p className="text-muted">Loading numbers…</p>;
  const t = stats.today;
  const v = t.views;
  const stopName = (id: string) => {
    const s = ix?.net.stops.find((x) => x.id === id);
    return s ? (s.approx ? `Near ${s.name}` : s.name) : id;
  };
  const route = (ref: string) => ix?.routes.get(ref);

  return (
    <div className="flex flex-col gap-4">
      {/* the one headline number, then today's tiles */}
      <div className="grid gap-3 lg:grid-cols-[1.2fr_2fr]">
        <div className="relative flex flex-col justify-between overflow-hidden rounded-[24px] bg-brand p-6 text-brand-ink shadow-glass [&>:not([aria-hidden])]:relative">
          <div className="pointer-events-none absolute -top-16 -right-16 h-56 w-56 rounded-full bg-white opacity-25 blur-3xl" aria-hidden />
          <div className="text-sm font-semibold opacity-90">Phones using K-connect today</div>
          <div className="relative mt-2 text-[84px] leading-none font-light tracking-tighter">{fmtInt(t.visitors)}</div>
          <div className="mt-2 text-sm opacity-90">
            {fmtInt(v.map ?? 0)} map opens · {fmtInt((v.stop ?? 0) + (v.park ?? 0))} stop and bus park boards · {fmtInt(v.plan ?? 0)} trip plans
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Tile label="Live buses now" value={fmtInt(t.liveNow)} note="sharing in the last 2 minutes" />
          <Tile label="Trips shared today" value={fmtInt(t.trips)} note={`${t.conductorTrips} by conductors · ${t.passengerTrips} by passengers`} />
          <Tile label="Conductors active today" value={fmtInt(t.conductorsActive)} note={`${fmtMinutes(t.sharedMinutes)} of live position shared`} />
          <Tile label="Arrival alerts set today" value={fmtInt(t.alerts)} />
          <Tile label="Opened from home screen" value={fmtInt(v.install ?? 0)} note="installed app, today" />
          <Tile label="New messages" value={fmtInt(stats.unread)} note={stats.unread ? "Open the inbox →" : "Inbox is clear"} onClick={onInbox} />
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Phones using K-connect" sub="Each phone counted once per day · last 30 days">
          <DailyColumns label="Phones" data={stats.days.map((d) => ({ day: d.day, value: d.visitors }))} />
        </Panel>
        <Panel title="Trips shared live" sub="Conductor and passenger trips started each day · last 30 days">
          <DailyColumns label="Trips" data={stats.days.map((d) => ({ day: d.day, value: d.trips }))} />
        </Panel>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Most viewed stops" sub="Stop boards opened · last 7 days">
          <RankedBars empty="No stop boards opened yet." rows={(stats.top.stop ?? []).map((r) => ({ key: r.ref, label: stopName(r.ref), value: r.n }))} />
        </Panel>
        <Panel title="Most viewed bus parks" sub="Bus park boards opened · last 7 days">
          <RankedBars
            empty="No bus park boards opened yet."
            rows={(stats.top.park ?? []).map((r) => ({ key: r.ref, label: ix?.parkById.get(r.ref)?.name ?? r.ref, value: r.n }))}
          />
        </Panel>
        <Panel title="Most viewed routes" sub="Route pages opened · last 7 days">
          <RankedBars
            empty="No route pages opened yet."
            rows={(stats.top.route ?? []).map((r) => {
              const ro = route(r.ref);
              return {
                key: r.ref,
                label: ro ? (
                  <span className="flex items-center gap-2">
                    <RouteChip route={ro} size="sm" />
                    <span className="truncate">{ro.name}</span>
                  </span>
                ) : (
                  r.ref
                ),
                value: r.n,
              };
            })}
          />
        </Panel>
        <Panel title="Live trips by route" sub="Trips shared · last 7 days">
          <RankedBars
            empty="No trips shared this week yet."
            rows={stats.tripsByRoute.map((r) => {
              const ro = route(r.ref);
              return {
                key: r.ref,
                label: ro ? (
                  <span className="flex items-center gap-2">
                    <RouteChip route={ro} size="sm" />
                    <span className="truncate">{ro.name}</span>
                  </span>
                ) : (
                  r.ref
                ),
                value: r.n,
              };
            })}
          />
        </Panel>
        <Panel title="Conductors this week" sub="Trips and time spent sharing · last 7 days">
          {stats.conductors.length === 0 ? (
            <p className="text-sm text-muted">No conductor has shared a trip this week yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-faint">
                  <th className="pb-2 font-semibold">Conductor</th>
                  <th className="pb-2 text-right font-semibold">Trips</th>
                  <th className="pb-2 text-right font-semibold">Sharing</th>
                  <th className="pb-2 text-right font-semibold">Last trip</th>
                </tr>
              </thead>
              <tbody>
                {stats.conductors.map((c) => (
                  <tr key={c.id} className="border-t border-line">
                    <td className="py-2 font-semibold">{c.name}</td>
                    <td className="py-2 text-right tabular">{c.trips}</td>
                    <td className="py-2 text-right tabular">{fmtMinutes(c.minutes)}</td>
                    <td className="py-2 text-right text-muted">{ago(c.lastTrip)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="About these numbers" sub="How they are counted">
          <p className="text-sm text-muted">
            Phones are counted without knowing who uses them: each phone makes up a random number, and only a scrambled code of that number and the
            date is kept, so days cannot be linked. Visitors whose browser asks not to be tracked are not counted, so real use is a little higher.
            Days follow Kigali time.
          </p>
        </Panel>
      </div>
    </div>
  );
}
