"use client";
// The owner's control centre: today's numbers and trends, the website inbox, live trips and conductors,
// announcements, routes and the demo setting. Protected by the admin passcode (checked in the database),
// which is kept only for this browser tab.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { rpc, type RpcResult } from "@/lib/api.ts";
import BrandMark from "../BrandMark.tsx";
import ThemeToggle from "../ThemeToggle.tsx";
import { Backdrop } from "../site/parts.tsx";
import InboxPanel from "./Inbox.tsx";
import { Announcements, DemoSetting, LiveTrips, RoutesTable } from "./Manage.tsx";
import { BusesPanel, DeparturesPanel, ParksPanel, StaffSettings, type Bus, type Departure, type ParksData } from "./Operations.tsx";
import PeoplePanel, { type Person } from "./People.tsx";
import OverviewPanel from "./Overview.tsx";
import { btn, btnGhost, input, type Message, type Overview, type Prefill, type Stats } from "./shared.tsx";

const PASS_KEY = "k-connect-admin";
type Tab = "overview" | "inbox" | "live" | "people" | "parks" | "departures" | "buses" | "news" | "routes";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "inbox", label: "Inbox" },
  { id: "live", label: "Live buses" },
  { id: "people", label: "Drivers & agents" },
  { id: "parks", label: "Bus parks" },
  { id: "departures", label: "Departures" },
  { id: "buses", label: "Buses" },
  { id: "news", label: "Announcements" },
  { id: "routes", label: "Routes & settings" },
];

function initialTab(): Tab {
  const h = typeof window !== "undefined" ? window.location.hash.slice(1) : "";
  return TABS.some((t) => t.id === h) ? (h as Tab) : "overview";
}

export default function AdminApp() {
  const [pass, setPass] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(PASS_KEY);
    } catch {
      return null;
    }
  });
  const [typed, setTyped] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTabState] = useState<Tab>(initialTab);
  const [data, setData] = useState<Overview | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [prefill, setPrefill] = useState<Prefill | null>(null);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [parks, setParks] = useState<ParksData | null>(null);
  const [departures, setDepartures] = useState<Departure[] | null>(null);
  const [buses, setBuses] = useState<Bus[] | null>(null);
  const [agentsAddDrivers, setAgentsAddDrivers] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  const setTab = (t: Tab) => {
    setTabState(t);
    history.replaceState(null, "", `#${t}`);
  };

  const signOut = useCallback((reason?: string) => {
    try {
      sessionStorage.removeItem(PASS_KEY);
    } catch {}
    setPass(null);
    setErr(reason ?? null);
  }, []);

  /** Call a passcode-protected database function; a wrong or locked passcode signs out. */
  const callFn = useCallback(
    async (fn: string, args: Record<string, unknown>, p = pass) => {
      const r = await rpc<RpcResult>(fn, { p_pass: p, ...args });
      if (!r.ok && (r.error === "bad_passcode" || r.error === "too_many_attempts")) {
        signOut(r.error === "too_many_attempts" ? "Too many wrong tries. Wait 30 minutes." : "Wrong passcode.");
      }
      return r;
    },
    [pass, signOut],
  );
  const call = useCallback((action: string, args: Record<string, unknown> = {}, p = pass) => callFn("kc_admin", { p_action: action, p_args: args }, p), [callFn, pass]);

  const loadOverview = useCallback(async () => {
    const r = await call("overview");
    if (r.ok) setData(r as unknown as Overview);
  }, [call]);
  const loadStats = useCallback(async () => {
    const r = await callFn("kc_admin_stats", {});
    if (r.ok) setStats(r as unknown as Stats);
  }, [callFn]);
  const loadPeople = useCallback(async () => {
    const r = await callFn("kc_admin_people", { p_action: "list", p_args: {} });
    if (r.ok) setPeople(r.people as Person[]);
  }, [callFn]);
  const loadOps = useCallback(async () => {
    const [p, d, b, s] = await Promise.all([
      callFn("kc_admin_ops", { p_action: "parks", p_args: {} }),
      callFn("kc_admin_ops", { p_action: "departures", p_args: {} }),
      callFn("kc_admin_ops", { p_action: "buses", p_args: {} }),
      callFn("kc_admin_ops", { p_action: "settings", p_args: {} }),
    ]);
    if (p.ok) setParks(p as unknown as ParksData);
    if (d.ok) setDepartures(d.departures as Departure[]);
    if (b.ok) setBuses(b.buses as Bus[]);
    if (s.ok) setAgentsAddDrivers(!!s.agentsAddDrivers);
  }, [callFn]);
  const loadInbox = useCallback(async () => {
    const r = await callFn("kc_admin_inbox", { p_action: "list", p_args: {} });
    if (r.ok) setMessages(r.messages as Message[]);
  }, [callFn]);

  // keep everything fresh: live trips every 15 s, numbers and inbox every minute (paused while hidden)
  useEffect(() => {
    if (!pass) return;
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stop = false;
    const loop = async () => {
      if (!document.hidden) {
        const jobs: Promise<void>[] = [loadOverview()];
        if (n % 4 === 0) jobs.push(loadStats(), loadInbox(), loadPeople(), loadOps());
        await Promise.all(jobs).catch(() => {});
        n++;
      }
      if (!stop) timer = setTimeout(loop, 15000);
    };
    timer = setTimeout(loop, 0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [pass, loadOverview, loadStats, loadInbox, loadPeople, loadOps]);

  const signIn = async () => {
    setErr(null);
    setBusy(true);
    const p = typed.trim();
    const r = await call("check", {}, p).catch(() => ({ ok: false, error: "network" }) as RpcResult);
    setBusy(false);
    if (r.ok) {
      try {
        sessionStorage.setItem(PASS_KEY, p);
      } catch {}
      setPass(p);
      setTyped("");
    } else if (r.error === "network") setErr("No connection. Try again.");
  };

  const act = async (action: string, args: Record<string, unknown>) => {
    setBusy(true);
    const r = await call(action, args).catch(() => ({ ok: false, error: "network" }) as RpcResult);
    setBusy(false);
    if (!r.ok) setErr(`Could not ${action.replaceAll("_", " ")}: ${r.error ?? "unknown error"}`);
    await loadOverview();
    return r;
  };

  const inboxAction = async (action: "done" | "delete", args: Record<string, unknown>) => {
    const r = await callFn("kc_admin_inbox", { p_action: action, p_args: args }).catch(() => ({ ok: false }) as RpcResult);
    if (!r.ok) setErr("Could not update the message. Try again.");
    await Promise.all([loadInbox(), loadStats()]);
  };

  if (!pass) {
    return (
      <main className="relative isolate flex min-h-dvh items-center justify-center bg-bg px-4">
        <Backdrop />
        <div className="glass rise w-full max-w-sm rounded-[28px] p-7">
          <BrandMark size={48} />
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">K-connect control center</h1>
          <p className="mt-1 text-sm text-muted">For the K-connect owner only.</p>
          <input
            type="password"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && signIn()}
            placeholder="Admin passcode"
            className={`${input} mt-5 w-full`}
            autoFocus
          />
          {err && <p className="mt-2 text-sm font-semibold text-danger">{err}</p>}
          <button type="button" className={`${btn} mt-3 w-full`} disabled={busy || !typed} onClick={signIn}>
            Sign in
          </button>
        </div>
      </main>
    );
  }

  const unread = stats?.unread ?? messages?.filter((m) => !m.done).length ?? 0;

  return (
    <div className="relative isolate min-h-dvh bg-bg">
      <Backdrop />
      <header className="sticky top-0 z-30 px-3 pt-3">
        <div className="glass mx-auto flex h-16 max-w-7xl items-center gap-3 rounded-full pr-3 pl-3">
          <BrandMark size={36} />
          <div className="leading-tight">
            <div className="font-extrabold tracking-tight">K-connect</div>
            <div className="text-xs text-muted">Control center</div>
          </div>
          <nav className="ml-auto flex items-center gap-2">
            <ThemeToggle className="h-9 w-9 rounded-xl border border-card-line bg-card" />
            <Link href="/" className={`${btnGhost} hidden items-center sm:inline-flex`} target="_blank">
              Website
            </Link>
            <Link href="/map" className={`${btnGhost} hidden items-center sm:inline-flex`} target="_blank">
              Live map
            </Link>
            <button type="button" className={btnGhost} onClick={() => signOut()}>
              Sign out
            </button>
          </nav>
        </div>
        {/* phones: the sections as a scrolling row */}
        <div className="no-scrollbar mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-1 pt-2 pb-1 lg:hidden">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold ${tab === t.id ? "bg-brand text-brand-ink" : "glass"}`}
            >
              {t.label}
              {t.id === "inbox" && unread > 0 && <span className="ml-1.5 rounded-full bg-danger px-1.5 text-xs text-white">{unread}</span>}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <nav className="hidden w-52 shrink-0 lg:block" aria-label="Control center sections">
          <ul className="glass sticky top-24 space-y-1 rounded-[24px] p-2">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-sm font-semibold ${
                    tab === t.id ? "bg-brand-soft text-brand" : "text-muted hover:bg-card-hover hover:text-text"
                  }`}
                >
                  {t.label}
                  {t.id === "inbox" && unread > 0 && <span className="rounded-full bg-danger px-1.5 text-xs text-white tabular">{unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="min-w-0 flex-1">
          {err && (
            <button type="button" className="mb-4 w-full rounded-xl bg-demo-soft p-3 text-left text-sm font-semibold text-demo" onClick={() => setErr(null)}>
              {err} <span className="font-normal">(tap to close)</span>
            </button>
          )}
          {tab === "overview" && <OverviewPanel stats={stats} onInbox={() => setTab("inbox")} />}
          {tab === "inbox" && (
            <InboxPanel
              messages={messages}
              onAction={inboxAction}
              onMakeConductor={(p) => {
                setPrefill(p);
                setTab("people");
              }}
            />
          )}
          {(tab === "live" || tab === "news" || tab === "routes") && !data && <p className="text-muted">Loading…</p>}
          {data && tab === "live" && <LiveTrips data={data} act={act} onRefresh={loadOverview} />}
          {tab === "people" && <PeoplePanel people={people} call={(fn, args) => callFn(fn, args)} reload={loadPeople} prefill={prefill} />}
          {tab === "parks" && <ParksPanel data={parks} />}
          {tab === "departures" && <DeparturesPanel rows={departures} call={(fn, args) => callFn(fn, args)} reload={loadOps} />}
          {tab === "buses" && <BusesPanel rows={buses} />}
          {data && tab === "news" && <Announcements data={data} act={act} busy={busy} />}
          {data && tab === "routes" && (
            <div className="flex flex-col gap-4">
              <DemoSetting data={data} act={act} />
              <StaffSettings agentsAddDrivers={agentsAddDrivers} call={(fn, args) => callFn(fn, args)} reload={loadOps} />
              <RoutesTable data={data} act={act} />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
