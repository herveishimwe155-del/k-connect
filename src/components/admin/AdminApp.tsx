"use client";
// The owner's control centre: today's numbers and trends, the website inbox, live trips, drivers and agents,
// announcements, routes and the demo setting. Protected by the admin passcode (checked in the database),
// which is kept only for this browser tab.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { rpc, type RpcResult } from "@/lib/api.ts";
import BrandMark from "../BrandMark.tsx";
import ThemeToggle from "../ThemeToggle.tsx";
import BookingsPanel, { type BookingsData } from "./Bookings.tsx";
import GpsPanel, { type GpsData } from "./Gps.tsx";
import HealthPanel, { type Health } from "./Health.tsx";
import InboxPanel from "./Inbox.tsx";
import { Announcements, DemoSetting, LiveTrips, RoutesTable } from "./Manage.tsx";
import { BusesPanel, DeparturesPanel, ParksPanel, StaffSettings, type Bus, type Departure, type ParksData } from "./Operations.tsx";
import PeoplePanel, { type Person } from "./People.tsx";
import OverviewPanel from "./Overview.tsx";
import PostersPanel from "./Posters.tsx";
import ReportsPanel, { type Report } from "./Reports.tsx";
import SmsPanel, { type SmsStatus } from "./Sms.tsx";
import WeekSummary, { type Week } from "./Week.tsx";
import { btn, btnGhost, input, type Message, type Overview, type Prefill, type Stats } from "./shared.tsx";

const PASS_KEY = "k-connect-admin";
type Tab = "overview" | "inbox" | "reports" | "bookings" | "live" | "people" | "parks" | "departures" | "buses" | "gps" | "posters" | "sms" | "news" | "routes" | "health";
const TABS: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "inbox", label: "Inbox" },
  { id: "reports", label: "Rider reports" },
  { id: "bookings", label: "Seat bookings" },
  { id: "live", label: "Live buses" },
  { id: "people", label: "Drivers & agents" },
  { id: "parks", label: "Bus parks" },
  { id: "departures", label: "Departures" },
  { id: "buses", label: "Buses" },
  { id: "gps", label: "GPS trackers" },
  { id: "posters", label: "Posters & sheets" },
  { id: "sms", label: "SMS service" },
  { id: "news", label: "Announcements" },
  { id: "routes", label: "Routes & settings" },
  { id: "health", label: "System health" },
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
  const [reports, setReports] = useState<Report[] | null>(null);
  const [week, setWeek] = useState<Week | null>(null);
  const [sms, setSms] = useState<SmsStatus | null>(null);
  const [gps, setGps] = useState<GpsData | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [bookings, setBookings] = useState<BookingsData | null>(null);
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

  const loadReports = useCallback(async () => {
    const r = await callFn("kc_admin_reports", { p_action: "list", p_args: {} });
    if (r.ok) setReports(r.reports as Report[]);
  }, [callFn]);
  const loadGps = useCallback(async () => {
    const r = await callFn("kc_admin_gps", { p_action: "list", p_args: {} });
    if (r.ok) setGps(r as unknown as GpsData);
  }, [callFn]);
  const loadBookings = useCallback(async () => {
    const r = await callFn("kc_admin_bookings", { p_action: "list", p_args: {} });
    if (r.ok) setBookings(r as unknown as BookingsData);
  }, [callFn]);
  const loadHealth = useCallback(async () => {
    const r = await callFn("kc_admin_health", {});
    if (r.ok) setHealth(r as unknown as Health);
  }, [callFn]);
  const loadSms = useCallback(async () => {
    const r = await callFn("kc_admin_sms", { p_action: "status", p_args: {} });
    if (r.ok) setSms(r as unknown as SmsStatus);
  }, [callFn]);
  const loadWeek = useCallback(async () => {
    const r = await callFn("kc_admin_week", {});
    if (r.ok) setWeek(r as unknown as Week);
  }, [callFn]);

  // keep everything fresh: live trips every 15 s, numbers and inbox every minute (paused while hidden)
  useEffect(() => {
    if (!pass) return;
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stop = false;
    const loop = async () => {
      if (!document.hidden) {
        const jobs: Promise<void>[] = [loadOverview(), loadGps(), loadHealth()];
        if (n % 4 === 0) jobs.push(loadStats(), loadInbox(), loadPeople(), loadOps(), loadReports(), loadWeek(), loadSms(), loadBookings());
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
  }, [pass, loadOverview, loadStats, loadInbox, loadPeople, loadOps, loadReports, loadWeek, loadSms, loadGps, loadHealth, loadBookings]);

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

  const reportAction = async (action: "done" | "delete", args: Record<string, unknown>) => {
    const r = await callFn("kc_admin_reports", { p_action: action, p_args: args }).catch(() => ({ ok: false }) as RpcResult);
    if (!r.ok) setErr("Could not update the report. Try again.");
    await Promise.all([loadReports(), loadWeek()]);
  };

  if (!pass) {
    return (
      <main className="relative isolate flex min-h-dvh items-center justify-center bg-bg px-4">
        <div className="panel rise w-full max-w-sm rounded-[20px] p-7">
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
  const openReports = reports?.filter((r) => !r.done).length ?? 0;

  return (
    <div className="relative isolate min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-[var(--panel)] backdrop-blur-xl backdrop-saturate-[1.8]">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
          <BrandMark size={30} />
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-[-0.01em]">K-connect</div>
            <div className="text-xs text-muted">Control center</div>
          </div>
          <nav className="ml-auto flex items-center gap-2">
            <ThemeToggle className="h-9! w-9! text-muted hover:text-text" />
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
        <div className="no-scrollbar mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-2.5 lg:hidden">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold ${tab === t.id ? "bg-text text-bg" : "bg-card text-text"}`}
            >
              {t.label}
              {t.id === "inbox" && unread > 0 && <span className="ml-1.5 rounded-full bg-danger px-1.5 text-xs text-white">{unread}</span>}
              {t.id === "reports" && openReports > 0 && <span className="ml-1.5 rounded-full bg-danger px-1.5 text-xs text-white">{openReports}</span>}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <nav className="hidden w-52 shrink-0 lg:block" aria-label="Control center sections">
          <ul className="sticky top-20 space-y-0.5">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex h-10 w-full items-center justify-between rounded-xl px-3 text-left text-sm font-semibold ${
                    tab === t.id ? "bg-card-hover text-text" : "text-muted hover:bg-card hover:text-text"
                  }`}
                >
                  {t.label}
                  {t.id === "inbox" && unread > 0 && <span className="rounded-full bg-danger px-1.5 text-xs text-white tabular">{unread}</span>}
                  {t.id === "reports" && openReports > 0 && <span className="rounded-full bg-danger px-1.5 text-xs text-white tabular">{openReports}</span>}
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
          {tab === "overview" && (
            <div className="flex flex-col gap-4">
              <WeekSummary week={week} />
              <OverviewPanel stats={stats} onInbox={() => setTab("inbox")} />
            </div>
          )}
          {tab === "reports" && <ReportsPanel reports={reports} onAction={reportAction} />}
          {tab === "gps" && <GpsPanel data={gps} call={(fn, args) => callFn(fn, args)} reload={loadGps} />}
          {tab === "health" && <HealthPanel health={health} />}
          {tab === "bookings" && <BookingsPanel data={bookings} call={(fn, args) => callFn(fn, args)} reload={loadBookings} />}
          {tab === "posters" && <PostersPanel />}
          {tab === "sms" && <SmsPanel status={sms} call={(fn, args) => callFn(fn, args)} reload={loadSms} />}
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
