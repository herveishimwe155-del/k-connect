"use client";
// GPS trackers fitted in buses: register each one with its bus and route, give it its private link,
// and see what it is doing. K-connect finds the direction from the way the bus moves.
import { useState } from "react";
import type { RpcResult } from "@/lib/api.ts";
import { SITE_URL } from "@/site/url.ts";
import { useApp } from "@/lib/store.ts";
import { RouteChip } from "../ui.tsx";
import { Panel, ago, btn, btnGhost, input } from "./shared.tsx";

export interface GpsDevice {
  id: string;
  name: string;
  uniqueId: string | null;
  token: string;
  plate: string | null;
  route: string | null;
  operator: string | null;
  active: boolean;
  lastAt: string | null;
  lastLat: number | null;
  lastLon: number | null;
  lastSpeed: number | null;
  note: string | null;
  trip: { pattern: string; along: number; offRoute: boolean; lastPing: string } | null;
}
export interface GpsData {
  fleetKey: string;
  devices: GpsDevice[];
}

const ENDPOINT = `${SITE_URL}/api/gps`;
const OPERATORS = ["KBS", "RFTC", "Royal Express", "Ecofleet", "Other"];

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={btnGhost}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {}
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

function status(d: GpsDevice): { text: string; tone: "live" | "wait" | "off" } {
  if (!d.active) return { text: "Switched off", tone: "off" };
  if (!d.lastAt) return { text: "Not seen yet", tone: "off" };
  const seconds = (Date.now() - new Date(d.lastAt).getTime()) / 1000;
  if (seconds > 180) return { text: `Silent since ${ago(d.lastAt)}`, tone: "off" };
  if (d.trip && !d.trip.offRoute) return { text: "LIVE on its route", tone: "live" };
  return { text: d.note ? d.note[0].toUpperCase() + d.note.slice(1) : "Connected", tone: "wait" };
}

export default function GpsPanel({ data, call, reload }: { data: GpsData | null; call: (fn: string, args: Record<string, unknown>) => Promise<RpcResult>; reload: () => Promise<void> }) {
  const ix = useApp((s) => s.net);
  const [form, setForm] = useState({ name: "", uniqueId: "", plate: "", route: "", operator: "KBS" });
  const [msg, setMsg] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const act = async (action: string, args: Record<string, unknown>) => {
    const r = await call("kc_admin_gps", { p_action: action, p_args: args });
    await reload();
    return r;
  };
  if (!data) return <p className="text-muted">Loading…</p>;
  const routes = ix?.net.routes ?? [];
  const patternName = (id: string) => {
    const g = ix?.patterns.get(id);
    return g ? `${g.pattern.ref} → ${g.pattern.to}` : id;
  };

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Add a GPS tracker"
        sub="One tracker per bus. Choose the bus's route: K-connect works out the direction by itself from the way the bus moves, and ends each trip at the last stop."
      >
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input className={input} placeholder="Name (e.g. KBS bus 12)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className={input} placeholder="Tracker ID / IMEI (optional)" value={form.uniqueId} onChange={(e) => setForm({ ...form, uniqueId: e.target.value })} />
          <input className={input} placeholder="Number plate" value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value.toUpperCase() })} />
          <select className={input} value={form.route} onChange={(e) => setForm({ ...form, route: e.target.value })} aria-label="Route">
            <option value="">Route…</option>
            {routes.map((r) => (
              <option key={r.ref} value={r.ref}>
                {r.ref} · {r.name}
              </option>
            ))}
          </select>
          <select className={input} value={form.operator} onChange={(e) => setForm({ ...form, operator: e.target.value })} aria-label="Operator">
            {OPERATORS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            className={btn}
            disabled={!form.name.trim() || !form.route}
            onClick={async () => {
              const r = await act("add", form);
              if (r.ok) {
                setMsg(`${form.name} added. Open it below to see its private link.`);
                setOpen(String(r.id));
                setForm({ ...form, name: "", uniqueId: "", plate: "" });
              } else setMsg(r.error === "id_taken" ? "Another tracker already has this ID." : "Could not add the tracker.");
            }}
          >
            Add tracker
          </button>
          {msg && <span className="text-sm text-muted">{msg}</span>}
        </div>
      </Panel>

      <Panel title={`Trackers (${data.devices.length})`} sub="A tracker shows as LIVE once it is moving along its route. Riders see it like a driver's bus.">
        {data.devices.length === 0 ? (
          <p className="text-sm text-muted">No trackers yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {data.devices.map((d) => {
              const st = status(d);
              const route = d.route ? ix?.routes.get(d.route) : undefined;
              const link = `${ENDPOINT}/${d.token}`;
              return (
                <li key={d.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {route && <RouteChip route={route} size="sm" />}
                    <span className="font-semibold">{d.name}</span>
                    {d.plate && <span className="text-muted">{d.plate}</span>}
                    {d.operator && <span className="text-muted">· {d.operator}</span>}
                    <span
                      className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        st.tone === "live" ? "bg-live-soft text-live" : st.tone === "wait" ? "bg-demo-soft text-demo" : "bg-card text-muted"
                      }`}
                    >
                      {st.text}
                    </span>
                    <button type="button" className={btnGhost} onClick={() => setOpen(open === d.id ? null : d.id)}>
                      {open === d.id ? "Close" : "Open"}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {d.trip ? `On trip ${patternName(d.trip.pattern)} · ` : ""}
                    {d.lastAt ? `last position ${ago(d.lastAt)}` : "no position yet"}
                    {d.lastSpeed != null ? ` · ${Math.round(d.lastSpeed * 3.6)} km/h` : ""}
                    {d.lastLat != null && d.lastLon != null && (
                      <>
                        {" · "}
                        <a className="text-brand underline" href={`https://www.openstreetmap.org/?mlat=${d.lastLat}&mlon=${d.lastLon}#map=17/${d.lastLat}/${d.lastLon}`} target="_blank" rel="noreferrer">
                          where
                        </a>
                      </>
                    )}
                  </p>
                  {open === d.id && (
                    <div className="mt-3 rounded-xl bg-card p-3 text-sm">
                      <p className="font-semibold">Private link for this tracker</p>
                      <p className="mt-1 text-xs text-muted">Put this as the tracker&apos;s server address. Anyone with the link can send positions for this bus: keep it private, or make a new one.</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <code className="min-w-0 flex-1 rounded-lg bg-surface px-2 py-1.5 text-xs break-all">{link}</code>
                        <Copy text={link} />
                      </div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-xs font-semibold">
                          Route
                          <select className={input} value={d.route ?? ""} onChange={(e) => act("set", { id: d.id, route: e.target.value })}>
                            <option value="">No route</option>
                            {routes.map((r) => (
                              <option key={r.ref} value={r.ref}>
                                {r.ref} · {r.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex flex-col gap-1 text-xs font-semibold">
                          Number plate
                          <input className={input} defaultValue={d.plate ?? ""} onBlur={(e) => e.target.value !== (d.plate ?? "") && act("set", { id: d.id, plate: e.target.value })} />
                        </label>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={btnGhost} onClick={() => act("set", { id: d.id, active: !d.active })}>
                          {d.active ? "Switch off" : "Switch on"}
                        </button>
                        <button
                          type="button"
                          className={btnGhost}
                          onClick={() => window.confirm("Make a new link? The tracker stops working until you give it the new one.") && act("new_link", { id: d.id })}
                        >
                          New link
                        </button>
                        <button type="button" className={btnGhost} onClick={() => window.confirm(`Delete ${d.name}?`) && act("delete", { id: d.id })}>
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title="How to connect a tracker" sub="Any of these works. Positions every 5 to 15 seconds are ideal.">
        <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed">
          <li>
            <b>A phone in the bus with the free Traccar Client app</b> (Android or iPhone). It keeps sending even when the screen is locked. In the app, set
            <i> Server URL</i> to the tracker&apos;s private link above, and <i>Frequency</i> to 10 seconds.
          </li>
          <li>
            <b>A GPS tracker box</b> that can send to a web address (often called HTTP, OsmAnd or &ldquo;custom server&rdquo; mode): give it the private link above.
          </li>
          <li>
            <b>Many trackers through a tracking server</b> (for example Traccar, which understands most tracker brands). Add each tracker here with its
            <i> Tracker ID / IMEI</i>, then set the server to forward positions as JSON to:
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 rounded-lg bg-card px-2 py-1.5 text-xs break-all">
                {ENDPOINT}/{data.fleetKey}
              </code>
              <Copy text={`${ENDPOINT}/${data.fleetKey}`} />
              <button
                type="button"
                className={btnGhost}
                onClick={() => window.confirm("Make a new fleet key? Forwarding stops until the server gets the new address.") && act("new_fleet_key", {})}
              >
                New key
              </button>
            </div>
            <p className="mt-1 text-xs text-muted">
              In Traccar: <code>forward.enable = true</code>, <code>forward.json = true</code>, <code>forward.url</code> = the address above.
            </p>
          </li>
          <li>
            <b>Ecofleet or another operator&apos;s system</b> can send the same way (one address for all their buses), or share a GTFS-Realtime feed.
          </li>
        </ol>
      </Panel>
    </div>
  );
}
