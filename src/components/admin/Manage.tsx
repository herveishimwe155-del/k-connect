"use client";
// The owner's day-to-day tools: live trips, announcements, routes, demo buses.
import { routeFareRange } from "@/core/fares.ts";
import { useState } from "react";
import type { RpcResult } from "@/lib/api.ts";
import { useApp, type DemoMode } from "@/lib/store.ts";
import { RouteChip } from "../ui.tsx";
import { ago, btn, btnGhost, input, Panel, type Overview } from "./shared.tsx";

type Act = (action: string, args: Record<string, unknown>) => Promise<RpcResult>;

export function LiveTrips({ data, act, onRefresh }: { data: Overview; act: Act; onRefresh: () => void }) {
  const ix = useApp((s) => s.net);
  return (
    <Panel
      title="Live trips"
      sub="Buses sharing their position right now"
      right={
        <button type="button" className={btnGhost} onClick={onRefresh}>
          Refresh
        </button>
      }
    >
      {data.trips.length === 0 && <p className="text-sm text-muted">No buses are sharing their position right now.</p>}
      <ul className="divide-y divide-line">
        {data.trips.map((t) => {
          const g = ix?.patterns.get(t.pattern);
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              {g && <RouteChip route={g.route} size="sm" />}
              <span className="font-semibold">→ {g?.pattern.to ?? t.pattern}</span>
              <span className="text-muted">
                {t.plate ?? "no plate"} · {t.source === "conductor" ? `driver ${t.conductor ?? ""}`.trim() : `${t.riders} passenger(s)`} · last position {ago(t.lastPing)}
              </span>
              {t.offRoute && <span className="rounded bg-demo-soft px-1.5 font-bold text-demo">off route</span>}
              {t.crowding && <span className="rounded bg-card px-1.5">{t.crowding}</span>}
              <a href={`/bus/${encodeURIComponent(t.id)}`} target="_blank" rel="noreferrer" className={`${btnGhost} ml-auto inline-flex items-center`}>
                Show on map
              </a>
              <button type="button" className={btnGhost} onClick={() => act("end_trip", { id: t.id })}>
                End
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function Announcements({ data, act, busy }: { data: Overview; act: Act; busy: boolean }) {
  const [alert, setAlert] = useState({ en: "", rw: "", fr: "", sw: "" });
  return (
    <Panel title="Announcements" sub="A message that scrolls along the top of everyone's map">
      <form
        className="mb-3 grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await act("add_alert", alert);
          if (r.ok) setAlert({ en: "", rw: "", fr: "", sw: "" });
        }}
      >
        <input className={input} placeholder="English (required), e.g. Road closed at Sonatubes until 14:00" value={alert.en} onChange={(e) => setAlert({ ...alert, en: e.target.value })} required maxLength={280} />
        <input className={input} placeholder="Kinyarwanda (optional)" value={alert.rw} onChange={(e) => setAlert({ ...alert, rw: e.target.value })} maxLength={280} />
        <input className={input} placeholder="Français (optional)" value={alert.fr} onChange={(e) => setAlert({ ...alert, fr: e.target.value })} maxLength={280} />
        <input className={input} placeholder="Kiswahili (optional)" value={alert.sw} onChange={(e) => setAlert({ ...alert, sw: e.target.value })} maxLength={280} />
        <button className={btn} disabled={busy || !alert.en.trim()}>
          Publish announcement
        </button>
      </form>
      <ul className="divide-y divide-line">
        {data.alerts.map((a) => (
          <li key={a.id} className="flex items-center gap-2 py-2 text-sm">
            <span className="flex-1">{a.text_en}</span>
            <button type="button" className={btnGhost} onClick={() => act("end_alert", { id: a.id })}>
              Remove
            </button>
          </li>
        ))}
        {data.alerts.length === 0 && <li className="text-sm text-muted">No announcements. Riders see the standard K-connect message.</li>}
      </ul>
    </Panel>
  );
}

export function DemoSetting({ data, act }: { data: Overview; act: Act }) {
  return (
    <Panel title="Demo buses" sub="What riders see by default. Riders who picked a setting themselves keep their choice.">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["off", "Hidden"],
            ["map", "On the map only (minutes only for real buses)"],
            ["showcase", "Map + minutes (for presentations)"],
          ] as [DemoMode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => act("set_demo_mode", { mode: m })}
            className={`${btnGhost} ${data.demoMode === m ? "border-brand bg-brand-soft text-brand" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>
    </Panel>
  );
}

export function RoutesTable({ data, act }: { data: Overview; act: Act }) {
  const ix = useApp((s) => s.net);
  const [routeEdits, setRouteEdits] = useState<Record<string, { altCode: string }>>({});
  const [q, setQ] = useState("");
  const routes = (ix?.net.routes ?? []).filter((r) => !q || `${r.ref} ${r.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel
      title="Routes: fares and Ecofleet codes"
      sub="Fares are RURA's official distance-based fares (April 2026): from 237 RWF for a short ride to the whole-route price shown. Riders tap in and out. Add Ecofleet's code (A1, B2…) when you know it."
      right={<input className={`${input} h-9 w-44`} placeholder="Find a route" value={q} onChange={(e) => setQ(e.target.value)} />}
    >
      <div className="divide-y divide-line">
        {routes.map((r) => {
          const o = data.routes[r.ref];
          const e = routeEdits[r.ref] ?? { altCode: o?.altCode ?? "" };
          const range = ix ? routeFareRange(ix.patternList.filter((g) => g.pattern.ref === r.ref)) : null;
          return (
            <div key={r.ref} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <RouteChip route={{ ...r, altCode: null }} size="sm" />
              <span className="min-w-40 flex-1 truncate">{r.name}</span>
              <span className="w-28 text-right text-muted tabular" title="RURA, distance-based">
                {range ? `${range.min}–${range.max.toLocaleString("en-US")} RWF` : "—"}
              </span>
              <input
                className={`${input} h-9 w-24`}
                placeholder="e.g. A1"
                value={e.altCode}
                maxLength={12}
                onChange={(ev) => setRouteEdits({ ...routeEdits, [r.ref]: { ...e, altCode: ev.target.value.toUpperCase() } })}
              />
              <button
                type="button"
                className={btnGhost}
                disabled={!routeEdits[r.ref]}
                onClick={async () => {
                  const res = await act("set_route", { ref: r.ref, fare: "", altCode: e.altCode });
                  if (res.ok)
                    setRouteEdits((all) => {
                      const next = { ...all };
                      delete next[r.ref];
                      return next;
                    });
                }}
              >
                Save
              </button>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
