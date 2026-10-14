"use client";
// The bus park agent's dashboard: record buses as they leave (riders see them as ESTIMATED buses),
// keep the park board up to date (buses waiting, next to leave), check riders' seat tickets, and sign up drivers.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PatternGeo } from "@/core/types.ts";
import type { Crowding } from "@/core/vehicles.ts";
import { rpc, type RpcResult } from "@/lib/api.ts";
import { useNow } from "@/lib/fleet.ts";
import { fmtAge, fmtClock } from "@/lib/format.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconCheck, IconPark } from "../icons.tsx";
import { RouteChip } from "../ui.tsx";
import TicketCheck from "./TicketCheck.tsx";
import { CodeSignIn, codeWhatsApp, LanguagePicker, StaffShell, storage, TOKEN_KEY, type Me } from "./common.tsx";

interface Home {
  ok: boolean;
  error?: string;
  name: string;
  park: string | null;
  canAddDrivers: boolean;
  board: { pattern: string; waiting: number; nextAt: string | null; updated: string }[];
  departures: { id: number; pattern: string; plate: string | null; crowding: Crowding | null; at: string; cancelled: boolean; mine: boolean }[];
  plates: string[];
  drivers: { id: string; name: string; phone: string | null; hint: string; active: boolean; lastSeen: string | null }[];
}
type Tab = "depart" | "board" | "tickets" | "drivers";
const NEXT_OPTIONS: (number | null)[] = [0, 5, 10, 15, 30, null];
const field = "h-12 rounded-2xl border border-card-line bg-card px-4 text-base font-semibold outline-none focus:ring-2 focus:ring-brand";

export default function AgentApp() {
  const t = useT();
  const router = useRouter();
  const ix = useApp((s) => s.net);
  const now = useNow(15000);
  const [savedToken] = useState(() => storage.get(TOKEN_KEY));
  const [token, setToken] = useState<string | null>(null);
  const [checking, setChecking] = useState(!!savedToken);
  const [home, setHome] = useState<Home | null>(null);
  const [tab, setTab] = useState<Tab>("depart");
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // departures
  const [pick, setPick] = useState<string | null>(null);
  const [plate, setPlate] = useState("");
  const [crowd, setCrowd] = useState<Crowding | null>(null);
  // board (local edits until saved)
  const [edits, setEdits] = useState<Record<string, { waiting: number; nextIn: number | null }>>({});
  // drivers
  const [dName, setDName] = useState("");
  const [dPhone, setDPhone] = useState("");
  const [newCode, setNewCode] = useState<{ name: string; code: string; phone: string | null } | null>(null);
  const [changingPark, setChangingPark] = useState(false);

  const signOut = useCallback(() => {
    storage.set(TOKEN_KEY, null);
    setToken(null);
    setHome(null);
  }, []);

  const load = useCallback(
    async (tok: string) => {
      const r = await rpc<Home>("kc_agent_home", { p_token: tok });
      if (r.ok) setHome(r);
      else if (r.error === "not_agent") router.replace("/driver");
      else if (r.error === "signed_out") signOut();
      return r;
    },
    [router, signOut],
  );

  // saved session
  useEffect(() => {
    if (!savedToken) return;
    rpc<Me>("kc_conductor_me", { p_token: savedToken })
      .then(async (r) => {
        if (!r.ok) storage.set(TOKEN_KEY, null);
        else if (r.role === "driver") router.replace("/driver");
        else {
          setToken(savedToken);
          await load(savedToken);
        }
      })
      .catch(() => setToken(savedToken))
      .finally(() => setChecking(false));
  }, [savedToken, load, router]);

  // keep the dashboard fresh while it is open
  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => !document.hidden && load(token).catch(() => {}), 30000);
    return () => clearInterval(id);
  }, [token, load]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast((x) => (x === m ? null : x)), 4000);
  };

  const park = home?.park ? ix?.parkById.get(home.park) : undefined;
  // routes that start at this bus park
  const leaving = useMemo<PatternGeo[]>(
    () => (ix && park ? ix.patternList.filter((g) => park.stops.includes(g.pattern.stops[0])).sort((a, b) => a.pattern.ref.localeCompare(b.pattern.ref, "en", { numeric: true })) : []),
    [ix, park],
  );

  if (checking || !ix) return <StaffShell title={t("agt.title")}>{<p className="px-1 text-muted">{t("common.loading")}</p>}</StaffShell>;

  if (!token) {
    return (
      <StaffShell title={t("agt.title")}>
        <CodeSignIn
          help={t("agt.codeHelp")}
          intro={t("agt.intro")}
          onSignedIn={(tok, who) => {
            if (who.role === "driver") {
              router.replace("/driver");
              return;
            }
            setToken(tok);
            load(tok).catch(() => {});
          }}
        />
      </StaffShell>
    );
  }
  if (!home) return <StaffShell title={t("agt.title")}>{<p className="px-1 text-muted">{t("common.loading")}</p>}</StaffShell>;

  // ---- which bus park? ----
  if (!park || changingPark) {
    const parks = [...ix.net.parks].sort((a, b) => a.name.localeCompare(b.name));
    return (
      <StaffShell title={t("agt.title")} name={home.name}>
        <h2 className="px-1 text-xl font-semibold tracking-tight">{t("agt.choosePark")}</h2>
        <div className="grid grid-cols-2 gap-2">
          {parks.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={async () => {
                const r = await rpc<RpcResult>("kc_agent_set_park", { p_token: token, p_park: p.id });
                if (r.ok) {
                  setChangingPark(false);
                  await load(token);
                }
              }}
              className={`panel flex min-h-14 items-center gap-2 rounded-2xl px-3 text-left text-sm font-semibold ${home.park === p.id ? "ring-2 ring-brand" : ""}`}
            >
              <IconPark size={18} className="shrink-0 text-brand" />
              {p.name}
            </button>
          ))}
        </div>
      </StaffShell>
    );
  }

  const recordDeparture = async () => {
    if (!pick) return;
    setBusy(true);
    try {
      const r = await rpc<RpcResult>("kc_agent_departure", { p_token: token, p_pattern: pick, p_plate: plate, p_crowding: crowd });
      const g = ix.patterns.get(pick)!;
      if (r.ok) {
        flash(t("agt.recorded", { ref: g.pattern.ref, to: g.pattern.to }));
        setPlate("");
        setCrowd(null);
        setPick(null);
        await load(token);
      } else flash(r.error === "duplicate" ? t("agt.duplicate") : t("cond.error"));
    } catch {
      flash(t("cond.error"));
    } finally {
      setBusy(false);
    }
  };

  const boardRow = (pid: string) => {
    if (edits[pid]) return edits[pid];
    const b = home.board.find((x) => x.pattern === pid);
    const nextIn = b?.nextAt ? Math.max(0, Math.round((new Date(b.nextAt).getTime() - now) / 60000)) : null;
    return { waiting: b?.waiting ?? 0, nextIn: nextIn == null ? null : (NEXT_OPTIONS.filter((x): x is number => x != null).find((x) => x >= nextIn) ?? 30) };
  };
  const saveBoard = async () => {
    setBusy(true);
    try {
      const rows = leaving.map((g) => ({ pattern: g.pattern.id, ...boardRow(g.pattern.id) }));
      const r = await rpc<RpcResult>("kc_agent_board", { p_token: token, p_rows: rows });
      if (r.ok) {
        setEdits({});
        flash(t("agt.saved"));
        await load(token);
      } else flash(t("cond.error"));
    } catch {
      flash(t("cond.error"));
    } finally {
      setBusy(false);
    }
  };

  const addDriver = async () => {
    setBusy(true);
    try {
      const r = await rpc<RpcResult>("kc_agent_add_driver", { p_token: token, p_name: dName, p_phone: dPhone });
      if (r.ok) {
        setNewCode({ name: dName, code: String(r.code), phone: dPhone || null });
        setDName("");
        setDPhone("");
        await load(token);
      } else flash(r.error === "not_allowed" ? t("agt.notAllowed") : t("cond.error"));
    } catch {
      flash(t("cond.error"));
    } finally {
      setBusy(false);
    }
  };

  const lastBoard = home.board.reduce((m, b) => Math.max(m, new Date(b.updated).getTime()), 0);

  return (
    <StaffShell title={t("agt.title")} name={home.name} wide>
      <section className="panel flex items-center gap-3 rounded-[20px] px-4 py-3">
        <IconPark className="shrink-0 text-brand" />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-muted">{t("park.title")}</div>
          <div className="truncate text-xl font-semibold tracking-tight">{park.name}</div>
        </div>
        <button type="button" onClick={() => setChangingPark(true)} className="rounded-xl bg-card px-3 py-2 text-sm font-semibold">
          {t("agt.changePark")}
        </button>
      </section>

      <nav className="panel grid grid-cols-4 gap-1 rounded-2xl p-1">
        {(
          [
            ["depart", t("agt.tabDepart")],
            ["board", t("agt.tabBoard")],
            ["tickets", t("chk.tab")],
            ["drivers", t("agt.tabDrivers")],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`h-11 rounded-xl text-sm font-semibold transition ${tab === k ? "bg-brand text-brand-ink shadow-sm" : "text-muted hover:text-text"}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {toast && (
        <p className="panel rise flex items-center gap-2 rounded-2xl p-3 text-sm font-semibold" role="status">
          <IconCheck size={18} className="text-live" /> {toast}
        </p>
      )}

      {tab === "depart" && (
        <>
          <section className="panel flex flex-col gap-4 rounded-[20px] p-5">
            <h2 className="text-lg font-semibold tracking-tight">{t("agt.whichRoute")}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {leaving.map((g) => (
                <button
                  key={g.pattern.id}
                  type="button"
                  onClick={() => setPick(g.pattern.id)}
                  aria-pressed={pick === g.pattern.id}
                  className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-3 text-left font-semibold transition ${
                    pick === g.pattern.id ? "border-brand bg-brand-soft" : "border-card-line bg-card hover:bg-card-hover"
                  }`}
                >
                  <RouteChip route={g.route} />
                  <span className="min-w-0 flex-1 truncate">→ {g.pattern.to}</span>
                </button>
              ))}
            </div>
            <label className="flex flex-col gap-2">
              <span className="text-sm font-semibold">{t("agt.plate")}</span>
              <input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder={t("cond.platePh")} maxLength={20} className={field} />
            </label>
            {home.plates.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {home.plates.map((p) => (
                  <button key={p} type="button" onClick={() => setPlate(p)} className={`h-9 rounded-full px-3 text-sm font-semibold ${plate === p ? "bg-brand text-brand-ink" : "bg-card"}`}>
                    {p}
                  </button>
                ))}
              </div>
            )}
            <div>
              <span className="text-sm font-semibold">{t("agt.howFull")}</span>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(["many", "some", "full"] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCrowd(crowd === c ? null : c)}
                    aria-pressed={crowd === c}
                    className={`h-12 rounded-2xl text-sm font-semibold ${
                      crowd === c ? (c === "full" ? "bg-danger text-white" : c === "some" ? "bg-demo text-white" : "bg-live text-white") : "bg-card"
                    }`}
                  >
                    {t(`crowd.${c}`)}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" disabled={busy || !pick} onClick={recordDeparture} className="h-16 rounded-2xl bg-live text-xl font-bold text-white shadow-panel disabled:opacity-40">
              {t("agt.left")}
            </button>
          </section>

          <section className="panel rounded-[20px] p-5">
            <h2 className="mb-2 text-sm font-semibold text-muted">{t("agt.today")}</h2>
            {home.departures.length === 0 && <p className="text-sm text-muted">{t("agt.none")}</p>}
            <ul className="divide-y divide-line">
              {home.departures.map((d) => {
                const g = ix.patterns.get(d.pattern);
                const recent = now - new Date(d.at).getTime() < 60 * 60000;
                return (
                  <li key={d.id} className={`flex items-center gap-2 py-2.5 text-sm ${d.cancelled ? "opacity-50" : ""}`}>
                    <span className="w-12 font-semibold tabular">{fmtClock(new Date(d.at).getTime())}</span>
                    {g && <RouteChip route={g.route} size="sm" />}
                    <span className="min-w-0 flex-1 truncate">
                      → {g?.pattern.to ?? d.pattern}
                      {d.plate && <span className="text-muted"> · {d.plate}</span>}
                    </span>
                    {d.cancelled ? (
                      <span className="text-xs text-muted">{t("agt.undone")}</span>
                    ) : (
                      d.mine &&
                      recent && (
                        <button
                          type="button"
                          onClick={async () => {
                            await rpc("kc_agent_departure_cancel", { p_token: token, p_id: d.id });
                            await load(token);
                          }}
                          className="rounded-lg bg-card px-2.5 py-1 text-xs font-semibold"
                        >
                          {t("agt.undo")}
                        </button>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}

      {tab === "board" && (
        <section className="panel flex flex-col gap-3 rounded-[20px] p-5">
          <p className="text-sm text-muted">{t("agt.boardHelp")}</p>
          {lastBoard > 0 && <p className="text-xs text-faint">{t("common.updated", { t: fmtAge(t, now - lastBoard) })}</p>}
          <ul className="divide-y divide-line">
            {leaving.map((g) => {
              const row = boardRow(g.pattern.id);
              const edit = (p: (r: typeof row) => Partial<typeof row>) =>
                setEdits((all) => {
                  const cur = all[g.pattern.id] ?? row;
                  return { ...all, [g.pattern.id]: { ...cur, ...p(cur) } };
                });
              return (
                <li key={g.pattern.id} className="flex flex-col gap-3 py-4">
                  <div className="flex items-center gap-2">
                    <RouteChip route={g.route} />
                    <span className="min-w-0 flex-1 truncate font-semibold">→ {g.pattern.to}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="w-24 text-sm text-muted">{t("agt.waiting")}</span>
                    <div className="flex items-center gap-1 rounded-2xl bg-card p-1">
                      <button type="button" onClick={() => edit((r) => ({ waiting: Math.max(0, r.waiting - 1) }))} className="h-10 w-10 rounded-xl text-xl font-semibold hover:bg-card-hover" aria-label="−">
                        −
                      </button>
                      <span className="w-10 text-center text-2xl font-semibold tabular">{row.waiting}</span>
                      <button type="button" onClick={() => edit((r) => ({ waiting: Math.min(50, r.waiting + 1) }))} className="h-10 w-10 rounded-xl text-xl font-semibold hover:bg-card-hover" aria-label="+">
                        +
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="w-24 text-sm text-muted">{t("agt.nextLeaves")}</span>
                    {NEXT_OPTIONS.map((n) => (
                      <button
                        key={String(n)}
                        type="button"
                        onClick={() => edit(() => ({ nextIn: n }))}
                        className={`h-9 min-w-12 rounded-full px-3 text-sm font-semibold ${row.nextIn === n ? "bg-brand text-brand-ink" : "bg-card"}`}
                      >
                        {n == null ? "—" : n === 0 ? t("agt.now") : `${n} min`}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <button type="button" disabled={busy} onClick={saveBoard} className="h-14 rounded-2xl bg-brand text-lg font-bold text-brand-ink disabled:opacity-50">
            {t("agt.saveBoard")}
          </button>
        </section>
      )}

      {tab === "tickets" && token && <TicketCheck token={token} />}

      {tab === "drivers" && (
        <>
          <section className="panel flex flex-col gap-3 rounded-[20px] p-5">
            <h2 className="text-lg font-semibold tracking-tight">{t("agt.addDriver")}</h2>
            {home.canAddDrivers ? (
              <>
                <input value={dName} onChange={(e) => setDName(e.target.value)} placeholder={t("agt.driverName")} maxLength={80} className={field} />
                <input value={dPhone} onChange={(e) => setDPhone(e.target.value)} placeholder={t("agt.driverPhone")} inputMode="tel" maxLength={30} className={field} />
                <button type="button" disabled={busy || !dName.trim()} onClick={addDriver} className="h-14 rounded-2xl bg-brand text-lg font-bold text-brand-ink disabled:opacity-50">
                  {t("agt.create")}
                </button>
              </>
            ) : (
              <p className="text-sm text-muted">{t("agt.notAllowed")}</p>
            )}
            {newCode && (
              <div className="rounded-2xl bg-live-soft p-4">
                <p className="text-sm">{t("agt.codeFor", { name: newCode.name })}</p>
                <p className="mt-1 font-mono text-3xl font-bold tracking-widest">{newCode.code}</p>
                <p className="mt-1 text-sm text-muted">{t("agt.codeOnce")}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={codeWhatsApp({ ...newCode, role: "driver" })} target="_blank" rel="noreferrer" className="rounded-xl bg-live px-3 py-2 text-sm font-semibold text-white">
                    {t("agt.whatsapp")}
                  </a>
                  <button type="button" onClick={() => navigator.clipboard?.writeText(newCode.code)} className="rounded-xl bg-card px-3 py-2 text-sm font-semibold">
                    {t("agt.copy")}
                  </button>
                  <button type="button" onClick={() => setNewCode(null)} className="rounded-xl bg-card px-3 py-2 text-sm font-semibold">
                    {t("common.close")}
                  </button>
                </div>
              </div>
            )}
          </section>
          <section className="panel rounded-[20px] p-5">
            <h2 className="mb-2 text-sm font-semibold text-muted">{t("agt.myDrivers")}</h2>
            {home.drivers.length === 0 && <p className="text-sm text-muted">{t("agt.noDrivers")}</p>}
            <ul className="divide-y divide-line">
              {home.drivers.map((d) => (
                <li key={d.id} className={`flex items-center gap-2 py-2.5 text-sm ${d.active ? "" : "opacity-50"}`}>
                  <span className="min-w-0 flex-1 truncate font-semibold">{d.name}</span>
                  <span className="text-xs text-muted">…{d.hint}</span>
                  <span className="text-xs text-muted">{d.lastSeen ? t("agt.lastSeen", { t: fmtAge(t, now - new Date(d.lastSeen).getTime()) }) : "—"}</span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      <div className="mt-auto flex flex-col gap-3 pt-4">
        <LanguagePicker />
        <button type="button" onClick={signOut} className="text-sm text-muted underline">
          {t("cond.signOut")}
        </button>
      </div>
    </StaffShell>
  );
}
