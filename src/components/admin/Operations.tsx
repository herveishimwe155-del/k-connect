"use client";
// Bus parks (agents, boards, departures today), the departures log, buses seen, and staff settings.
import type { RpcResult } from "@/lib/api.ts";
import { fmtClock } from "@/lib/format.ts";
import { useApp } from "@/lib/store.ts";
import { CrowdBadge, RouteChip } from "../ui.tsx";
import { ago, btnGhost, fmtInt, Panel } from "./shared.tsx";

export interface ParksData {
  agents: { id: string; name: string; park: string | null; active: boolean; lastSeen: string | null }[];
  board: { park: string; pattern: string; waiting: number; nextAt: string | null; updated: string }[];
  departuresToday: Record<string, number>;
}
export interface Departure {
  id: number;
  park: string;
  pattern: string;
  plate: string | null;
  crowding: "many" | "some" | "full" | null;
  at: string;
  cancelled: boolean;
  agent: string | null;
}
export interface Bus {
  plate: string;
  lastSeen: string;
  pattern: string;
  trips: number;
  departures: number;
}

type Call = (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;

export function ParksPanel({ data }: { data: ParksData | null }) {
  const ix = useApp((s) => s.net);
  if (!data || !ix) return <p className="text-muted">Loading bus parks…</p>;
  const total = Object.values(data.departuresToday).reduce((a, b) => a + b, 0);
  // parks with an agent or activity first
  const parks = [...ix.net.parks].sort((a, b) => {
    const score = (id: string) => (data.agents.some((g) => g.park === id) ? 100 : 0) + (data.departuresToday[id] ?? 0);
    return score(b.id) - score(a.id) || a.name.localeCompare(b.name);
  });
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="panel rounded-[20px] p-4">
          <div className="text-sm font-semibold text-muted">Departures recorded today</div>
          <div className="mt-1 text-4xl font-semibold tracking-[-0.03em]">{fmtInt(total)}</div>
        </div>
        <div className="panel rounded-[20px] p-4">
          <div className="text-sm font-semibold text-muted">Bus park agents</div>
          <div className="mt-1 text-4xl font-semibold tracking-[-0.03em]">{data.agents.filter((a) => a.active).length}</div>
        </div>
        <div className="panel rounded-[20px] p-4">
          <div className="text-sm font-semibold text-muted">Parks with an agent</div>
          <div className="mt-1 text-4xl font-semibold tracking-[-0.03em]">
            {new Set(data.agents.filter((a) => a.active && a.park).map((a) => a.park)).size} / {ix.net.parks.length}
          </div>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {parks.map((p) => {
          const agents = data.agents.filter((a) => a.park === p.id && a.active);
          const board = data.board.filter((b) => b.park === p.id && (b.waiting > 0 || b.nextAt));
          return (
            <Panel key={p.id} title={p.name} sub={`${data.departuresToday[p.id] ?? 0} departures recorded today`}>
              <p className="text-sm text-muted">{agents.length ? `Agent: ${agents.map((a) => `${a.name} (seen ${ago(a.lastSeen)})`).join(", ")}` : "No agent assigned."}</p>
              {board.length > 0 && (
                <ul className="mt-3 divide-y divide-line">
                  {board.map((b) => {
                    const g = ix.patterns.get(b.pattern);
                    const next = b.nextAt ? Math.round((new Date(b.nextAt).getTime() - Date.now()) / 60000) : null;
                    return (
                      <li key={b.pattern} className="flex items-center gap-2 py-2 text-sm">
                        {g && <RouteChip route={g.route} size="sm" />}
                        <span className="min-w-0 flex-1 truncate">→ {g?.pattern.to}</span>
                        <span className="font-semibold tabular">{b.waiting} waiting</span>
                        {next != null && <span className="text-xs text-brand">{next <= 0 ? "leaving now" : `next in ${next} min`}</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
              {board.length > 0 && <p className="mt-2 text-xs text-faint">Board updated {ago(board.reduce((m, b) => (b.updated > m ? b.updated : m), board[0].updated))}</p>}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}

export function DeparturesPanel({ rows, call, reload }: { rows: Departure[] | null; call: Call; reload: () => Promise<void> }) {
  const ix = useApp((s) => s.net);
  return (
    <Panel title="Departures today" sub="Buses the bus park agents saw leave. Riders see them on the map as ESTIMATED buses.">
      {!rows && <p className="text-sm text-muted">Loading…</p>}
      {rows && rows.length === 0 && <p className="text-sm text-muted">No departures recorded yet today.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-faint">
              <th className="pb-2 font-semibold">Time</th>
              <th className="pb-2 font-semibold">Bus park</th>
              <th className="pb-2 font-semibold">Route</th>
              <th className="pb-2 font-semibold">Plate</th>
              <th className="pb-2 font-semibold">How full</th>
              <th className="pb-2 font-semibold">Agent</th>
              <th className="pb-2" />
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((d) => {
              const g = ix?.patterns.get(d.pattern);
              return (
                <tr key={d.id} className={`border-t border-line ${d.cancelled ? "opacity-50" : ""}`}>
                  <td className="py-2 font-semibold tabular">{fmtClock(new Date(d.at).getTime())}</td>
                  <td className="py-2">{ix?.parkById.get(d.park)?.name ?? d.park}</td>
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      {g && <RouteChip route={g.route} size="sm" />}
                      <span className="truncate">→ {g?.pattern.to}</span>
                    </span>
                  </td>
                  <td className="py-2">{d.plate ?? "—"}</td>
                  <td className="py-2">{d.crowding ? <CrowdBadge c={d.crowding} /> : "—"}</td>
                  <td className="py-2 text-muted">{d.agent ?? "—"}</td>
                  <td className="py-2 text-right">
                    {d.cancelled ? (
                      <span className="text-xs text-muted">cancelled</span>
                    ) : (
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={async () => {
                          if (!window.confirm("Remove this departure from the map?")) return;
                          await call("kc_admin_ops", { p_action: "cancel_departure", p_args: { id: d.id } });
                          await reload();
                        }}
                      >
                        Cancel
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function BusesPanel({ rows }: { rows: Bus[] | null }) {
  const ix = useApp((s) => s.net);
  return (
    <Panel title="Buses seen" sub="Number plates from drivers' trips and recorded departures · last 30 days">
      {!rows && <p className="text-sm text-muted">Loading…</p>}
      {rows && rows.length === 0 && <p className="text-sm text-muted">No number plates recorded yet.</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-faint">
              <th className="pb-2 font-semibold">Plate</th>
              <th className="pb-2 font-semibold">Last route</th>
              <th className="pb-2 text-right font-semibold">Driver trips</th>
              <th className="pb-2 text-right font-semibold">Departures</th>
              <th className="pb-2 text-right font-semibold">Last seen</th>
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((b) => {
              const g = ix?.patterns.get(b.pattern);
              return (
                <tr key={b.plate} className="border-t border-line">
                  <td className="py-2 font-mono font-semibold">{b.plate}</td>
                  <td className="py-2">
                    <span className="flex items-center gap-2">
                      {g && <RouteChip route={g.route} size="sm" />}
                      <span className="truncate">→ {g?.pattern.to}</span>
                    </span>
                  </td>
                  <td className="py-2 text-right tabular">{b.trips}</td>
                  <td className="py-2 text-right tabular">{b.departures}</td>
                  <td className="py-2 text-right text-muted">{ago(b.lastSeen)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function StaffSettings({ agentsAddDrivers, call, reload }: { agentsAddDrivers: boolean | null; call: Call; reload: () => Promise<void> }) {
  return (
    <Panel title="Drivers and agents" sub="Who may hand out codes">
      <label className="flex items-center justify-between gap-4">
        <span className="text-sm">
          <span className="font-semibold">Agents can sign up drivers</span>
          <span className="block text-muted">Bus park agents create driver codes from their dashboard (at most 20 a day each).</span>
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={!!agentsAddDrivers}
          disabled={agentsAddDrivers == null}
          onClick={async () => {
            await call("kc_admin_ops", { p_action: "set_agents_add_drivers", p_args: { on: !agentsAddDrivers } });
            await reload();
          }}
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${agentsAddDrivers ? "bg-live" : "bg-card"}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${agentsAddDrivers ? "left-7" : "left-1"}`} />
        </button>
      </label>
    </Panel>
  );
}
