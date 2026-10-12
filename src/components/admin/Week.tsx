"use client";
// The owner's weekly summary: the last 7 days next to the 7 before, with a one-tap copy to WhatsApp.
import { useState } from "react";
import { useApp } from "@/lib/store.ts";
import { REPORT_LABEL } from "./Reports.tsx";
import { Panel, btnGhost, fmtInt, fmtMinutes } from "./shared.tsx";

interface WeekNumbers {
  from: string;
  to: string;
  phoneDays: number;
  busiestDay: { day: string; phones: number } | null;
  mapOpens: number;
  boards: number;
  plans: number;
  installs: number;
  driverTrips: number;
  passengerTrips: number;
  liveMinutes: number;
  departures: number;
  messages: number;
  reports: number;
  sms?: number;
  smsPhones?: number;
  topStops: { ref: string; n: number }[];
  topParks: { ref: string; n: number }[];
  reportKinds: Record<string, number>;
}
export interface Week {
  thisWeek: WeekNumbers;
  lastWeek: WeekNumbers;
  people: { drivers: number; agents: number };
  openReports: number;
  openMessages: number;
}

const day = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

function Change({ now, before }: { now: number; before: number }) {
  if (now === before) return <span className="text-xs text-faint">same as last week</span>;
  const up = now > before;
  return (
    <span className={`text-xs font-semibold ${up ? "text-live" : "text-danger"}`}>
      {up ? "↑" : "↓"} {fmtInt(Math.abs(now - before))} vs last week
    </span>
  );
}

export default function WeekSummary({ week }: { week: Week | null }) {
  const ix = useApp((s) => s.net);
  const [copied, setCopied] = useState(false);
  if (!week) return null;
  const w = week.thisWeek;
  const l = week.lastWeek;
  const stopName = (id: string) => ix?.net.stops.find((s) => s.id === id)?.name ?? id;
  const parkName = (id: string) => ix?.net.parks.find((p) => p.id === id)?.name ?? id;
  const range = `${day(w.from, { day: "numeric", month: "short" })} – ${day(w.to, { day: "numeric", month: "short" })}`;
  const perDay = Math.round(w.phoneDays / 7);

  const tiles: [string, number, number, string?][] = [
    ["Phones a day (average)", perDay, Math.round(l.phoneDays / 7)],
    ["Map opened", w.mapOpens, l.mapOpens],
    ["Stop and bus park boards", w.boards, l.boards],
    ["Trips planned", w.plans, l.plans],
    ["Trips shared by drivers", w.driverTrips, l.driverTrips, `${fmtMinutes(w.liveMinutes)} live`],
    ["Rides shared by passengers", w.passengerTrips, l.passengerTrips],
    ["Departures recorded by agents", w.departures, l.departures],
    ["Rider reports", w.reports, l.reports],
    ["Website messages", w.messages, l.messages],
    ["SMS questions answered", w.sms ?? 0, l.sms ?? 0, w.smsPhones ? `from ${fmtInt(w.smsPhones)} phones` : undefined],
  ];

  const lines = [
    `K-connect · week of ${range}`,
    `• Phones: about ${perDay} a day${w.busiestDay ? ` (busiest ${day(w.busiestDay.day, { weekday: "short", day: "numeric", month: "short" })}: ${w.busiestDay.phones})` : ""}`,
    `• Map opened ${w.mapOpens}× · ${w.boards} stop/bus park boards · ${w.plans} trips planned`,
    `• Drivers shared ${w.driverTrips} trips (${fmtMinutes(w.liveMinutes)} live) · passengers ${w.passengerTrips}`,
    `• Agents recorded ${w.departures} departures`,
    w.sms ? `• SMS: ${w.sms} questions from ${w.smsPhones ?? 0} phones` : "",
    `• Rider reports: ${w.reports}${
      Object.keys(w.reportKinds).length
        ? ` (${Object.entries(w.reportKinds)
            .map(([k, n]) => `${REPORT_LABEL[k] ?? k} ${n}`)
            .join(", ")})`
        : ""
    } · website messages: ${w.messages}`,
    w.topStops.length ? `• Most viewed stops: ${w.topStops.map((s) => stopName(s.ref)).join(", ")}` : "",
    w.topParks.length ? `• Most viewed bus parks: ${w.topParks.map((p) => parkName(p.ref)).join(", ")}` : "",
    `• Signed up: ${week.people.drivers} drivers, ${week.people.agents} bus park agents`,
    `• To look at: ${week.openReports} reports, ${week.openMessages} messages`,
  ].filter(Boolean);
  const text = lines.join("\n");

  return (
    <Panel
      title="This week"
      sub={`${range}, next to the 7 days before`}
      right={
        <div className="flex flex-wrap gap-2">
          <a className={`${btnGhost} inline-flex items-center`} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">
            Send to WhatsApp
          </a>
          <button
            type="button"
            className={btnGhost}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {}
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(([label, now, before, extra]) => (
          <div key={label} className="rounded-2xl bg-card p-3">
            <div className="text-xs font-semibold text-muted">{label}</div>
            <div className="mt-1 text-2xl font-semibold tracking-[-0.02em] tabular">{fmtInt(now)}</div>
            <div className="mt-0.5 flex flex-col">
              <Change now={now} before={before} />
              {extra && <span className="text-xs text-muted">{extra}</span>}
            </div>
          </div>
        ))}
      </div>
      {(w.topStops.length > 0 || w.topParks.length > 0) && (
        <p className="mt-3 text-sm text-muted">
          {w.topStops.length > 0 && <>Most viewed stops: {w.topStops.map((s) => stopName(s.ref)).join(", ")}. </>}
          {w.topParks.length > 0 && <>Most viewed bus parks: {w.topParks.map((p) => parkName(p.ref)).join(", ")}.</>}
        </p>
      )}
    </Panel>
  );
}
