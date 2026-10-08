"use client";
// The owner's day-to-day tools: live trips, conductors and their codes, announcements, routes, demo buses.
import { useState } from "react";
import type { RpcResult } from "@/lib/api.ts";
import { useApp, type DemoMode } from "@/lib/store.ts";
import { RouteChip } from "../ui.tsx";
import { ago, btn, btnGhost, input, Panel, type Overview, type Prefill } from "./shared.tsx";

type Act = (action: string, args: Record<string, unknown>) => Promise<RpcResult>;
const SITE = typeof window !== "undefined" ? window.location.origin : "https://k-connect-sigma.vercel.app";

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
                {t.plate ?? "no plate"} · {t.source === "conductor" ? (t.conductor ?? "conductor") : `${t.riders} passenger(s)`} · last position {ago(t.lastPing)}
              </span>
              {t.offRoute && <span className="rounded bg-demo-soft px-1.5 font-bold text-demo">off route</span>}
              {t.crowding && <span className="rounded bg-surface-2 px-1.5">{t.crowding}</span>}
              <button type="button" className={`${btnGhost} ml-auto`} onClick={() => act("end_trip", { id: t.id })}>
                End
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

export function Conductors({ data, act, busy, prefill }: { data: Overview; act: Act; busy: boolean; prefill: Prefill | null }) {
  const [newCode, setNewCode] = useState<{ name: string; code: string; phone: string | null } | null>(null);
  const [cName, setCName] = useState(prefill?.name ?? "");
  const [cPhone, setCPhone] = useState(prefill?.phone ?? "");
  const [cOp, setCOp] = useState("KBS");
  const [seenPrefill, setSeenPrefill] = useState(prefill);
  // a new "create conductor code" from the inbox fills the form
  if (prefill !== seenPrefill) {
    setSeenPrefill(prefill);
    if (prefill) {
      setCName(prefill.name);
      setCPhone(prefill.phone);
    }
  }

  const whatsapp = (c: { name: string; code: string; phone: string | null }) => {
    const text = [
      `Muraho ${c.name}! Kode yawe ya K-connect ni: ${c.code}`,
      `Fungura Location (GPS) na interineti, hanyuma ufungure ${SITE}/conductor, wandike kode rimwe gusa. Muri gare, mbere yo guhaguruka, kanda "Tangira urugendo".`,
      "",
      `Hello ${c.name}! Your K-connect conductor code is: ${c.code}`,
      `Turn on Location (GPS) and mobile data, open ${SITE}/conductor and enter the code once. At the bus park, before leaving, tap "Start trip".`,
    ].join("\n");
    const phone = (c.phone ?? "").replace(/[^\d]/g, "").replace(/^0/, "250");
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <Panel title="Conductors" sub="Give each conductor a personal code. It is shown only once.">
      <form
        className="mb-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await act("add_conductor", { name: cName, phone: cPhone, operator: cOp });
          if (r.ok) {
            setNewCode({ name: cName, code: String(r.code), phone: cPhone || null });
            setCName("");
            setCPhone("");
          }
        }}
      >
        <input className={input} placeholder="Name" value={cName} onChange={(e) => setCName(e.target.value)} required maxLength={80} />
        <input className={input} placeholder="Phone (07…)" value={cPhone} onChange={(e) => setCPhone(e.target.value)} maxLength={30} />
        <select className={input} value={cOp} onChange={(e) => setCOp(e.target.value)}>
          {["KBS", "Royal Express", "RFTC", "Other"].map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
        <button className={btn} disabled={busy || !cName.trim()}>
          Add
        </button>
      </form>
      {newCode && (
        <div className="mb-4 rounded-xl bg-live-soft p-3 text-sm">
          <p>
            Code for <strong>{newCode.name}</strong>: <span className="font-mono text-lg font-extrabold tracking-wider">{newCode.code}</span>
          </p>
          <p className="mt-1 text-muted">It is shown only now. Send it to the conductor, then close this box.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a className={`${btnGhost} inline-flex items-center`} href={whatsapp(newCode)} target="_blank" rel="noreferrer">
              Send by WhatsApp
            </a>
            <button type="button" className={btnGhost} onClick={() => navigator.clipboard?.writeText(newCode.code)}>
              Copy code
            </button>
            <button type="button" className={btnGhost} onClick={() => setNewCode(null)}>
              Close
            </button>
          </div>
        </div>
      )}
      {data.conductors.length === 0 && <p className="text-sm text-muted">No conductors yet. Add the first one above.</p>}
      <ul className="divide-y divide-line">
        {data.conductors.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
            <span className={`font-semibold ${c.active ? "" : "text-faint line-through"}`}>{c.name}</span>
            <span className="text-muted">
              {c.operator ?? ""} {c.phone ? `· ${c.phone}` : ""} · code …{c.hint} · seen {ago(c.lastSeen)}
            </span>
            <span className="ml-auto flex gap-2">
              <button
                type="button"
                className={btnGhost}
                onClick={async () => {
                  const r = await act("reset_code", { id: c.id });
                  if (r.ok) setNewCode({ name: c.name, code: String(r.code), phone: c.phone });
                }}
              >
                New code
              </button>
              <button type="button" className={btnGhost} onClick={() => act("set_conductor_active", { id: c.id, active: !c.active })}>
                {c.active ? "Disable" : "Enable"}
              </button>
            </span>
          </li>
        ))}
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
  const [routeEdits, setRouteEdits] = useState<Record<string, { fare: string; altCode: string }>>({});
  const [q, setQ] = useState("");
  const routes = (ix?.net.routes ?? []).filter((r) => !q || `${r.ref} ${r.name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Panel
      title="Routes: fares and Ecofleet codes"
      sub="Leave a box empty to use the OpenStreetMap value shown in grey."
      right={<input className={`${input} h-9 w-44`} placeholder="Find a route" value={q} onChange={(e) => setQ(e.target.value)} />}
    >
      <div className="divide-y divide-line">
        {routes.map((r) => {
          const o = data.routes[r.ref];
          const e = routeEdits[r.ref] ?? { fare: o?.fare?.toString() ?? "", altCode: o?.altCode ?? "" };
          return (
            <div key={r.ref} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <RouteChip route={{ ...r, altCode: null }} size="sm" />
              <span className="min-w-40 flex-1 truncate">{r.name}</span>
              <input
                className={`${input} h-9 w-24`}
                inputMode="numeric"
                placeholder={o?.fare == null && r.fare != null ? String(r.fare) : "RWF"}
                value={e.fare}
                onChange={(ev) => setRouteEdits({ ...routeEdits, [r.ref]: { ...e, fare: ev.target.value.replace(/\D/g, "") } })}
              />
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
                  const res = await act("set_route", { ref: r.ref, fare: e.fare, altCode: e.altCode });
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
