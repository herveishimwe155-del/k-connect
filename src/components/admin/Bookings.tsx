"use client";
// Seat bookings: which routes take bookings (and how many seats per half hour the bus company holds for
// K-connect riders), the money taken, upcoming tickets, and finding a rider's ticket when they call.
import { useState } from "react";
import type { RpcResult } from "@/lib/api.ts";
import { useApp } from "@/lib/store.ts";
import { fmtCode, kigaliDay, kigaliHM, WINDOW_MS, type Ticket } from "@/lib/tickets.ts";
import { RouteChip } from "../ui.tsx";
import { Panel, btn, btnGhost, fmtInt, input } from "./shared.tsx";

export interface BookingsData {
  paymentMode: string;
  routes: { ref: string; seats: number; enabled: boolean; operator: string | null }[];
  tickets: (Ticket & { created: string })[];
  totals: { today: number; todayRwf: number; week: number; weekRwf: number; used: number; cancelled: number };
}
type Call = (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;

const STATUS: Record<Ticket["status"], string> = {
  paid: "Paid",
  used: "Boarded",
  cancelled: "Cancelled",
  expired: "Not paid",
  pending: "Waiting for payment",
};

function TicketRows({ rows, onRefund }: { rows: (Ticket & { created: string })[]; onRefund: (code: string) => void }) {
  const ix = useApp((s) => s.net);
  const stop = (tk: Ticket, k: number) => {
    const g = ix?.patterns.get(tk.pattern);
    return g ? ix!.net.stops[g.pattern.stops[k]].name : "";
  };
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="py-2 pr-3 font-semibold">When</th>
            <th className="py-2 pr-3 font-semibold">Bus</th>
            <th className="py-2 pr-3 font-semibold">From → to</th>
            <th className="py-2 pr-3 font-semibold">Ticket</th>
            <th className="py-2 pr-3 font-semibold">Paid</th>
            <th className="py-2 pr-3 font-semibold">Status</th>
            <th />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((tk) => {
            const start = new Date(tk.window).getTime();
            const route = ix?.net.routes.find((r) => r.ref === tk.ref) ?? { ref: tk.ref, color: "#888", altCode: null };
            return (
              <tr key={tk.code}>
                <td className="py-2 pr-3 whitespace-nowrap tabular">
                  {kigaliDay(start).slice(5)} {kigaliHM(start)}–{kigaliHM(start + WINDOW_MS)}
                </td>
                <td className="py-2 pr-3">
                  <RouteChip route={route} size="sm" /> <span className="text-muted">→ {tk.to}</span>
                </td>
                <td className="max-w-[220px] truncate py-2 pr-3">
                  {stop(tk, tk.fromK)} → {stop(tk, tk.toK)}
                </td>
                <td className="py-2 pr-3 font-mono whitespace-nowrap">
                  {fmtCode(tk.code)} {tk.phoneTail && <span className="text-muted">···{tk.phoneTail}</span>}
                </td>
                <td className="py-2 pr-3 whitespace-nowrap tabular">
                  {fmtInt(tk.price)} RWF{" "}
                  {tk.payMode === "test" && <span className="rounded bg-demo-soft px-1 text-xs font-bold text-demo">TEST</span>}
                </td>
                <td className="py-2 pr-3">{STATUS[tk.status]}</td>
                <td className="py-2 text-right">
                  {(tk.status === "paid" || tk.status === "pending") && (
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() =>
                        window.confirm(`Cancel ticket ${fmtCode(tk.code)} and refund ${fmtInt(tk.price)} RWF?`) && onRefund(tk.code)
                      }
                    >
                      Refund
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function BookingsPanel({ data, call, reload }: { data: BookingsData | null; call: Call; reload: () => Promise<void> }) {
  const ix = useApp((s) => s.net);
  const [ref, setRef] = useState("");
  const [seats, setSeats] = useState("10");
  const [operator, setOperator] = useState("");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<(Ticket & { created: string })[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!data) return <p className="text-muted">Loading…</p>;

  const act = async (action: string, args: Record<string, unknown>) => {
    setErr(null);
    const r = await call("kc_admin_bookings", { p_action: action, p_args: args }).catch(() => ({ ok: false }) as RpcResult);
    if (!r.ok) setErr("That did not work. Try again.");
    await reload();
    return r;
  };
  const refs = [...new Set(ix?.net.routes.map((r) => r.ref) ?? [])].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const tiles: [string, string][] = [
    ["Seats sold today", fmtInt(data.totals.today)],
    ["Money today", `${fmtInt(data.totals.todayRwf)} RWF`],
    ["Seats sold (7 days)", fmtInt(data.totals.week)],
    ["Money (7 days)", `${fmtInt(data.totals.weekRwf)} RWF`],
    ["Riders boarded (7 days)", fmtInt(data.totals.used)],
    ["Cancelled (7 days)", fmtInt(data.totals.cancelled)],
  ];

  return (
    <div className="flex flex-col gap-4">
      {data.paymentMode === "test" && (
        <p className="rounded-2xl bg-demo-soft p-4 text-sm font-semibold text-demo">
          Payments are in TEST mode: riders can book and get real tickets, but no money is taken. Real MTN MoMo and Airtel Money payments
          start once K-connect has a merchant account with a payment company (see the owner&apos;s guide, section 10).
        </p>
      )}
      {err && <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-demo">{err}</p>}

      <Panel
        title="Seat bookings"
        sub="Riders plan ahead, pay, and show a QR code when they board. Agents check tickets in their Tickets tab."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tiles.map(([label, v]) => (
            <div key={label} className="rounded-2xl bg-card p-3">
              <div className="text-xs font-semibold text-muted">{label}</div>
              <div className="mt-1 text-2xl font-semibold tracking-[-0.02em] tabular">{v}</div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel
        title="Routes that take bookings"
        sub="Only open a route when its bus company has agreed to hold these seats for K-connect riders. Seats are per direction, per half hour."
      >
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            Route
            <select value={ref} onChange={(e) => setRef(e.target.value)} className={`${input} w-28`}>
              <option value="">Choose</option>
              {refs.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            Seats per half hour
            <input
              value={seats}
              onChange={(e) => setSeats(e.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              className={`${input} w-32`}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            Bus company
            <input
              value={operator}
              onChange={(e) => setOperator(e.target.value)}
              placeholder="e.g. KBS"
              maxLength={60}
              className={`${input} w-44`}
            />
          </label>
          <button
            type="button"
            className={btn}
            disabled={!ref || !Number(seats)}
            onClick={async () => {
              const r = await act("set_route", { ref, seats: Number(seats), enabled: true, operator });
              if (r.ok) setRef("");
            }}
          >
            Open for booking
          </button>
        </div>
        {data.routes.length === 0 ? (
          <p className="mt-4 text-sm text-muted">
            No route takes bookings yet. Riders don&apos;t see &ldquo;Book a seat&rdquo; until you open one.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {data.routes.map((r) => {
              const route = ix?.net.routes.find((x) => x.ref === r.ref) ?? { ref: r.ref, color: "#888", altCode: null };
              return (
                <li key={r.ref} className={`flex flex-wrap items-center gap-3 py-2.5 text-sm ${r.enabled ? "" : "opacity-50"}`}>
                  <RouteChip route={route} />
                  <span className="font-semibold tabular">{r.seats} seats / half hour</span>
                  <span className="text-muted">{r.operator ?? ""}</span>
                  <span className="ml-auto flex gap-2">
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() => act("set_route", { ref: r.ref, seats: r.seats, enabled: !r.enabled })}
                    >
                      {r.enabled ? "Pause" : "Open again"}
                    </button>
                    <button
                      type="button"
                      className={btnGhost}
                      onClick={() =>
                        window.confirm(`Stop bookings on ${r.ref}? Tickets already sold stay valid.`) &&
                        act("set_route", { ref: r.ref, seats: 0 })
                      }
                    >
                      Remove
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="Find a ticket"
        sub="When a rider calls: type their ticket code, or the last 3 digits of the phone number they paid with."
      >
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await call("kc_admin_bookings", { p_action: "find", p_args: { q: q.trim() } }).catch(
              () => ({ ok: false }) as RpcResult,
            );
            setFound(r.ok ? (r.tickets as (Ticket & { created: string })[]) : []);
          }}
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value.toUpperCase())}
            placeholder="K7Q4-2M9X or 567"
            className={`${input} w-60 font-mono`}
          />
          <button type="submit" className={btn} disabled={q.trim().length < 3}>
            Find
          </button>
        </form>
        {found &&
          (found.length ? (
            <div className="mt-4">
              <TicketRows rows={found} onRefund={(code) => act("refund", { code })} />
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">No ticket found.</p>
          ))}
      </Panel>

      <Panel title="Tickets from yesterday onwards" sub="Upcoming and recent seats, in departure order.">
        {data.tickets.length === 0 ? (
          <p className="text-sm text-muted">No tickets yet.</p>
        ) : (
          <TicketRows rows={data.tickets} onRefund={(code) => act("refund", { code })} />
        )}
      </Panel>
    </div>
  );
}
