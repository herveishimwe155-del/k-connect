"use client";
// Owner's admin page: conductor codes, live trips, announcements, fares/Ecofleet codes, demo default.
// Protected by the admin passcode (checked in the database); kept only for this browser tab.
import { useCallback, useEffect, useState } from "react";
import { rpc, type RpcResult } from "@/lib/api.ts";
import { useApp, type DemoMode } from "@/lib/store.ts";
import { RouteChip } from "../ui.tsx";

const PASS_KEY = "k-connect-admin";
const SITE = typeof window !== "undefined" ? window.location.origin : "https://k-connect-sigma.vercel.app";

interface Overview {
  trips: { id: string; pattern: string; source: string; plate: string | null; conductor: string | null; lastPing: string; started: string; offRoute: boolean; crowding: string | null; riders: number }[];
  conductors: { id: string; name: string; phone: string | null; operator: string | null; hint: string; active: boolean; lastSeen: string | null }[];
  alerts: { id: number; text_en: string; text_rw: string | null; created_at: string }[];
  routes: Record<string, { fare: number | null; altCode: string | null }>;
  demoMode: DemoMode;
  stats: { pingsToday: number; tripsToday: number };
}

const ago = (iso: string | null) => {
  if (!iso) return "never";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};

const input = "h-11 rounded-xl border border-line bg-surface px-3 outline-none focus:ring-2 focus:ring-brand";
const btn = "h-11 rounded-xl bg-brand px-4 font-bold text-brand-ink disabled:opacity-50";
const btnGhost = "h-9 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-surface-2";

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export default function AdminApp() {
  const ix = useApp((s) => s.net);
  const [pass, setPass] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(PASS_KEY);
    } catch {
      return null;
    }
  });
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [newCode, setNewCode] = useState<{ name: string; code: string; phone: string | null } | null>(null);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cOp, setCOp] = useState("KBS");
  const [alert, setAlert] = useState({ en: "", rw: "", fr: "", sw: "" });
  const [routeEdits, setRouteEdits] = useState<Record<string, { fare: string; altCode: string }>>({});
  const [busy, setBusy] = useState(false);

  const call = useCallback(
    async (action: string, args: Record<string, unknown> = {}, p = pass) => {
      const r = await rpc<RpcResult>("kc_admin", { p_pass: p, p_action: action, p_args: args });
      if (!r.ok && (r.error === "bad_passcode" || r.error === "too_many_attempts")) {
        try {
          sessionStorage.removeItem(PASS_KEY);
        } catch {}
        setPass(null);
        setErr(r.error === "too_many_attempts" ? "Too many wrong tries. Wait 30 minutes." : "Wrong passcode.");
      }
      return r;
    },
    [pass],
  );

  const refresh = useCallback(async () => {
    if (!pass) return;
    const r = await call("overview");
    if (r.ok) setData(r as unknown as Overview);
  }, [pass, call]);

  useEffect(() => {
    if (!pass) return;
    let stop = false;
    const loop = async () => {
      await refresh();
      if (!stop) timer = setTimeout(loop, 15000);
    };
    let timer = setTimeout(loop, 0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [pass, refresh]);

  const signIn = async () => {
    setErr(null);
    setBusy(true);
    const r = await call("check", {}, typed.trim());
    setBusy(false);
    if (r.ok) {
      try {
        sessionStorage.setItem(PASS_KEY, typed.trim());
      } catch {}
      setPass(typed.trim());
      setTyped("");
    }
  };

  const act = async (action: string, args: Record<string, unknown>) => {
    setBusy(true);
    const r = await call(action, args);
    setBusy(false);
    if (!r.ok) setErr(`Could not ${action.replaceAll("_", " ")}: ${r.error ?? "unknown error"}`);
    await refresh();
    return r;
  };

  if (!pass) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-4">
        <h1 className="text-2xl font-extrabold">K-connect admin</h1>
        <input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === "Enter" && signIn()} placeholder="Admin passcode" className={input} autoFocus />
        {err && <p className="text-sm font-semibold text-danger">{err}</p>}
        <button type="button" className={btn} disabled={busy || !typed} onClick={signIn}>
          Sign in
        </button>
      </main>
    );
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
    <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">K-connect admin</h1>
        <button
          type="button"
          className={btnGhost}
          onClick={() => {
            try {
              sessionStorage.removeItem(PASS_KEY);
            } catch {}
            setPass(null);
          }}
        >
          Sign out
        </button>
      </header>
      {err && (
        <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-demo" onClick={() => setErr(null)}>
          {err}
        </p>
      )}
      {!data && <p className="text-muted">Loading…</p>}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              ["Live buses now", data.trips.filter((t) => !t.offRoute).length],
              ["Trips today", data.stats.tripsToday],
              ["Positions today", data.stats.pingsToday],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-line bg-surface p-3">
                <div className="text-2xl font-extrabold tabular">{v}</div>
                <div className="text-xs text-muted">{k}</div>
              </div>
            ))}
          </div>

          <Section title="Live trips" right={<button type="button" className={btnGhost} onClick={refresh}>Refresh</button>}>
            {data.trips.length === 0 && <p className="text-sm text-muted">No buses are sharing their position right now.</p>}
            <ul className="divide-y divide-line">
              {data.trips.map((t) => {
                const g = ix?.patterns.get(t.pattern);
                return (
                  <li key={t.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    {g && <RouteChip route={g.route} size="sm" />}
                    <span className="font-semibold">→ {g?.pattern.to ?? t.pattern}</span>
                    <span className="text-muted">
                      {t.plate ?? "no plate"} · {t.source === "conductor" ? t.conductor ?? "conductor" : `${t.riders} passenger(s)`} · last position {ago(t.lastPing)}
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
          </Section>

          <Section title="Conductors">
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
                  <a className={btnGhost + " inline-flex items-center"} href={whatsapp(newCode)} target="_blank" rel="noreferrer">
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
          </Section>

          <Section title="Announcements (scrolling banner)">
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
          </Section>

          <Section title="Demo buses (default for riders)">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["off", "Hidden"],
                  ["map", "On the map only (minutes only for real buses)"],
                  ["showcase", "Map + minutes (for presentations)"],
                ] as [DemoMode, string][]
              ).map(([m, label]) => (
                <button key={m} type="button" onClick={() => act("set_demo_mode", { mode: m })} className={`${btnGhost} ${data.demoMode === m ? "border-brand bg-brand-soft text-brand" : ""}`}>
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted">Riders who picked a setting themselves keep their choice.</p>
          </Section>

          <Section title="Routes: fares and Ecofleet codes">
            <p className="mb-3 text-sm text-muted">Leave a box empty to use the OpenStreetMap value shown in grey.</p>
            <div className="divide-y divide-line">
              {ix?.net.routes.map((r) => {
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
                        await act("set_route", { ref: r.ref, fare: e.fare, altCode: e.altCode });
                        const next = { ...routeEdits };
                        delete next[r.ref];
                        setRouteEdits(next);
                      }}
                    >
                      Save
                    </button>
                  </div>
                );
              })}
            </div>
          </Section>
        </>
      )}
    </main>
  );
}
