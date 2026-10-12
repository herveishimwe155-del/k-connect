"use client";
// Drivers and bus agents: add them (a code is shown once), assign agents to a bus park, new codes, turn off.
import { useState } from "react";
import type { RpcResult } from "@/lib/api.ts";
import { useApp } from "@/lib/store.ts";
import { codeWhatsApp, type Role } from "../staff/common.tsx";
import { ago, btn, btnGhost, input, Panel, type Prefill } from "./shared.tsx";

export interface Person {
  id: string;
  name: string;
  phone: string | null;
  operator: string | null;
  role: Role;
  park: string | null;
  hint: string;
  active: boolean;
  lastSeen: string | null;
  created: string;
  addedBy: string | null;
  trips7: number;
  departures7: number;
  sharing: boolean;
}

type Call = (fn: string, args: Record<string, unknown>) => Promise<RpcResult>;

export default function PeoplePanel({ people, call, reload, prefill }: { people: Person[] | null; call: Call; reload: () => Promise<void>; prefill: Prefill | null }) {
  const ix = useApp((s) => s.net);
  const [role, setRole] = useState<Role>("driver");
  const [name, setName] = useState(prefill?.name ?? "");
  const [phone, setPhone] = useState(prefill?.phone ?? "");
  const [operator, setOperator] = useState("KBS");
  const [park, setPark] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [newCode, setNewCode] = useState<{ name: string; code: string; phone: string | null; role: Role } | null>(null);
  const [seenPrefill, setSeenPrefill] = useState(prefill);
  // a "Create driver code" from the inbox fills the form
  if (prefill !== seenPrefill) {
    setSeenPrefill(prefill);
    if (prefill) {
      setRole("driver");
      setName(prefill.name);
      setPhone(prefill.phone);
    }
  }
  const parks = [...(ix?.net.parks ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const parkName = (id: string | null) => (id ? (ix?.parkById.get(id)?.name ?? id) : "—");

  const add = async () => {
    setBusy(true);
    setErr(null);
    const r = await call("kc_admin_people", { p_action: "add", p_args: { role, name, phone, operator, park } }).catch(() => ({ ok: false }) as RpcResult);
    setBusy(false);
    if (r.ok) {
      setNewCode({ name, code: String(r.code), phone: phone || null, role });
      setName("");
      setPhone("");
      await reload();
    } else setErr("Could not add this person. Check the name and try again.");
  };
  const act = async (fn: string, args: Record<string, unknown>) => {
    const r = await call(fn, args).catch(() => ({ ok: false }) as RpcResult);
    if (!r.ok) setErr("That did not work. Try again.");
    await reload();
    return r;
  };

  const agents = (people ?? []).filter((p) => p.role === "agent");
  const drivers = (people ?? []).filter((p) => p.role === "driver");

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Add a driver or bus agent" sub="They get a personal code, shown only once. Send it by WhatsApp.">
        <div className="mb-3 inline-flex gap-1 rounded-xl bg-card p-1">
          {(["driver", "agent"] as const).map((r) => (
            <button key={r} type="button" onClick={() => setRole(r)} className={`h-9 rounded-lg px-4 text-sm font-semibold ${role === r ? "bg-brand text-brand-ink" : "text-muted"}`}>
              {r === "driver" ? "Driver" : "Bus park agent"}
            </button>
          ))}
        </div>
        <form
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input className={input} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
          <input className={input} placeholder="Phone (07…)" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} />
          <select className={input} value={operator} onChange={(e) => setOperator(e.target.value)} aria-label="Operator">
            {["KBS", "Royal Express", "RFTC", "Other"].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
          {role === "agent" && (
            <select className={input} value={park} onChange={(e) => setPark(e.target.value)} aria-label="Bus park">
              <option value="">Bus park…</option>
              {parks.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
          <button className={btn} disabled={busy || !name.trim()}>
            Add
          </button>
        </form>
        {err && <p className="mt-2 text-sm font-semibold text-danger">{err}</p>}
        {newCode && (
          <div className="mt-4 rounded-xl bg-live-soft p-3 text-sm">
            <p>
              Code for <strong>{newCode.name}</strong> ({newCode.role === "agent" ? "bus park agent" : "driver"}):{" "}
              <span className="font-mono text-lg font-extrabold tracking-wider">{newCode.code}</span>
            </p>
            <p className="mt-1 text-muted">It is shown only now. Send it, then close this box.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a className={`${btnGhost} inline-flex items-center`} href={codeWhatsApp(newCode)} target="_blank" rel="noreferrer">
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
      </Panel>

      <Panel title={`Bus park agents (${agents.length})`} sub="Each agent records departures and keeps the board of one bus park.">
        {!people && <p className="text-sm text-muted">Loading…</p>}
        {people && agents.length === 0 && <p className="text-sm text-muted">No agents yet. Add one above.</p>}
        <ul className="divide-y divide-line">
          {agents.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className={`font-semibold ${a.active ? "" : "text-faint line-through"}`}>{a.name}</span>
              <span className="text-muted">
                {a.phone ? `${a.phone} · ` : ""}code …{a.hint} · {a.departures7} departures this week · seen {ago(a.lastSeen)}
              </span>
              <span className="ml-auto flex flex-wrap gap-2">
                <select
                  className={`${input} h-9 text-sm`}
                  value={a.park ?? ""}
                  onChange={(e) => act("kc_admin_people", { p_action: "set_park", p_args: { id: a.id, park: e.target.value } })}
                  aria-label={`Bus park of ${a.name}`}
                >
                  <option value="">{parkName(null)}</option>
                  {parks.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <PersonActions p={a} act={act} onCode={(code) => setNewCode({ name: a.name, code, phone: a.phone, role: "agent" })} />
              </span>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title={`Drivers (${drivers.length})`} sub="Drivers share their bus's position hands-free.">
        {people && drivers.length === 0 && <p className="text-sm text-muted">No drivers yet. Add one above, or let agents sign them up.</p>}
        <ul className="divide-y divide-line">
          {drivers.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
              <span className={`font-semibold ${d.active ? "" : "text-faint line-through"}`}>{d.name}</span>
              {d.sharing && (
                <span className="inline-flex items-center gap-1 rounded-full bg-live-soft px-2 py-0.5 text-xs font-bold text-live">
                  <span className="live-dot" /> sharing now
                </span>
              )}
              <span className="text-muted">
                {d.operator ? `${d.operator} · ` : ""}
                {d.phone ? `${d.phone} · ` : ""}code …{d.hint} · {d.trips7} trips this week · seen {ago(d.lastSeen)}
                {d.addedBy ? ` · signed up by ${d.addedBy}` : ""}
              </span>
              <span className="ml-auto flex gap-2">
                <PersonActions p={d} act={act} onCode={(code) => setNewCode({ name: d.name, code, phone: d.phone, role: "driver" })} />
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function PersonActions({ p, act, onCode }: { p: Person; act: (fn: string, args: Record<string, unknown>) => Promise<RpcResult>; onCode: (code: string) => void }) {
  return (
    <>
      <button
        type="button"
        className={btnGhost}
        onClick={async () => {
          const r = await act("kc_admin", { p_action: "reset_code", p_args: { id: p.id } });
          if (r.ok) onCode(String(r.code));
        }}
      >
        New code
      </button>
      <button type="button" className={btnGhost} onClick={() => act("kc_admin", { p_action: "set_conductor_active", p_args: { id: p.id, active: !p.active } })}>
        {p.active ? "Turn off" : "Turn on"}
      </button>
      {/* when someone asks for their data to be erased: name, phone and code go; their trips stay without a name */}
      <button
        type="button"
        className={`${btnGhost} text-danger`}
        onClick={() => {
          if (confirm(`Delete ${p.name} for good? Their name, phone number and code are erased. Trips they shared stay in the numbers, without their name.`))
            act("kc_admin_people", { p_action: "delete", p_args: { id: p.id } });
        }}
      >
        Delete
      </button>
    </>
  );
}
