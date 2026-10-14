"use client";
// System health: is every part of K-connect working right now? Live positions, GPS trackers, alerts, SMS,
// the scheduled jobs, errors riders' phones ran into, and how full the database is.
import { Panel, ago, fmtInt } from "./shared.tsx";

export interface Health {
  now: string;
  live: {
    drivers: number;
    trackers: number;
    passengers: number;
    lastPosition: string | null;
  };
  lastPositionEver: string | null;
  estimated: number;
  trackers: { total: number; on: number; heard: number; onTrip: number };
  people: { drivers: number; agents: number };
  alertsWaiting: number;
  smsToday: number;
  open: { messages: number; reports: number };
  errors: {
    day: number;
    week: number;
    top: { message: string; n: number; last: string; page: string | null }[];
  };
  jobs: {
    name: string;
    schedule: string;
    last: { at: string; status: string } | null;
    failed_24h: number;
  }[];
  database: {
    sizeMb: number;
    kconnectMb: number;
    pings: number;
    trips: number;
  };
}

// the free Supabase plan allows 500 MB
const DB_LIMIT_MB = 500;
const JOB_LABEL: Record<string, string> = {
  "kconnect-alerts": "Arrival alerts",
  "kconnect-housekeeping": "Hourly clean-up",
  "kconnect-tickets-cleanup": "Nightly ticket clean-up",
};

type Level = "good" | "warn" | "bad" | "idle";
const DOT: Record<Level, string> = {
  good: "bg-live",
  warn: "bg-demo",
  bad: "bg-danger",
  idle: "bg-faint",
};

function Row({ level, title, detail }: { level: Level; title: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl bg-card p-3">
      <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${DOT[level]}`} aria-hidden />
      <div className="min-w-0">
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-sm text-muted">{detail}</div>
      </div>
    </li>
  );
}

export default function HealthPanel({ health }: { health: Health | null }) {
  if (!health) return <p className="text-muted">Loading…</p>;
  const h = health;
  const liveNow = h.live.drivers + h.live.trackers + h.live.passengers;
  const t = h.trackers;
  const failedJobs = h.jobs.filter((j) => j.failed_24h > 0 || (j.last && j.last.status !== "succeeded"));
  const dbShare = h.database.sizeMb / DB_LIMIT_MB;

  const rows: { level: Level; title: string; detail: string }[] = [
    {
      level: liveNow > 0 ? "good" : "idle",
      title: liveNow > 0 ? `${liveNow} bus${liveNow === 1 ? "" : "es"} sending live positions` : "No bus is sending its position right now",
      detail:
        liveNow > 0
          ? `${h.live.drivers} from drivers' phones · ${h.live.trackers} from GPS trackers · ${h.live.passengers} from passengers. Last position ${ago(h.live.lastPosition)}.`
          : `Last position ever received: ${ago(h.lastPositionEver)}. ${h.estimated} bus${h.estimated === 1 ? "" : "es"} shown as estimated from bus park departures.`,
    },
    {
      level: t.total === 0 ? "idle" : t.on > 0 && t.heard === 0 ? "warn" : "good",
      title:
        t.total === 0
          ? "No GPS tracker connected yet"
          : `GPS trackers: ${t.heard} of ${t.on} switched-on trackers heard in the last 3 minutes`,
      detail:
        t.total === 0
          ? "Add one in “GPS trackers” when a bus company agrees to send its positions."
          : `${t.onTrip} on a trip now · ${t.total} registered in total.${t.on > 0 && t.heard === 0 ? " None is sending: check the tracker's internet and link." : ""}`,
    },
    {
      level: failedJobs.length ? "bad" : h.jobs.length ? "good" : "warn",
      title: failedJobs.length
        ? `${failedJobs.length} scheduled job${failedJobs.length === 1 ? "" : "s"} failed in the last day`
        : "Scheduled jobs are running",
      detail: h.jobs.length
        ? h.jobs
            .map(
              (j) =>
                `${JOB_LABEL[j.name] ?? j.name}: ${j.last ? `${j.last.status === "succeeded" ? "ok" : j.last.status} ${ago(j.last.at)}` : "not run yet"}`,
            )
            .join(" · ")
        : "Could not read the job list.",
    },
    {
      level: h.errors.day > 50 ? "bad" : h.errors.day > 0 ? "warn" : "good",
      title: h.errors.day
        ? `${fmtInt(h.errors.day)} error${h.errors.day === 1 ? "" : "s"} on riders' phones in the last 24 hours`
        : "No errors on riders' phones in the last 24 hours",
      detail: `${fmtInt(h.errors.week)} in the last 7 days. Phones report errors automatically, without any personal data.`,
    },
    {
      level: dbShare > 0.8 ? "bad" : dbShare > 0.6 ? "warn" : "good",
      title: `Database ${h.database.sizeMb} MB of ${DB_LIMIT_MB} MB (free plan)`,
      detail: `K-connect uses ${h.database.kconnectMb} MB of it (the rest is Tickr, which shares the database) · ${fmtInt(h.database.pings)} stored positions · ${fmtInt(h.database.trips)} trips. Old positions are removed automatically.`,
    },
    {
      level: "good",
      title: `${h.alertsWaiting} arrival alert${h.alertsWaiting === 1 ? "" : "s"} waiting · ${h.smsToday} SMS answered today`,
      detail: `${h.people.drivers} drivers and ${h.people.agents} bus park agents can sign in.`,
    },
    {
      level: h.open.messages + h.open.reports > 0 ? "warn" : "good",
      title: h.open.messages + h.open.reports > 0 ? "Waiting for you" : "Nothing waiting for you",
      detail: `${h.open.messages} website message${h.open.messages === 1 ? "" : "s"} · ${h.open.reports} rider report${h.open.reports === 1 ? "" : "s"}`,
    },
  ];

  const worst: Level = rows.some((r) => r.level === "bad") ? "bad" : rows.some((r) => r.level === "warn") ? "warn" : "good";

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="System health"
        sub={`Checked ${new Date(h.now).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · refreshes every 15 seconds`}
        right={
          <span className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-sm font-semibold">
            <span className={`h-2.5 w-2.5 rounded-full ${DOT[worst]}`} aria-hidden />
            {worst === "good" ? "All good" : worst === "warn" ? "Worth a look" : "Needs attention"}
          </span>
        }
      >
        <ul className="grid gap-2 md:grid-cols-2">
          {rows.map((r) => (
            <Row key={r.title} {...r} />
          ))}
        </ul>
      </Panel>
      {h.errors.top.length > 0 && (
        <Panel title="Most common errors (7 days)" sub="Send this list to whoever maintains the app.">
          <ul className="flex flex-col gap-2">
            {h.errors.top.map((e) => (
              <li key={e.message} className="rounded-2xl bg-card p-3 text-sm">
                <div className="font-mono text-[13px] break-words">{e.message}</div>
                <div className="mt-1 text-muted">
                  {fmtInt(e.n)}× · last {ago(e.last)}
                  {e.page ? ` · on ${e.page}` : ""}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
