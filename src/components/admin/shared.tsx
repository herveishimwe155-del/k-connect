"use client";
import type { ReactNode } from "react";
import type { DemoMode } from "@/lib/store.ts";

export interface Overview {
  trips: { id: string; pattern: string; source: string; plate: string | null; conductor: string | null; lastPing: string; started: string; offRoute: boolean; crowding: string | null; riders: number }[];
  conductors: { id: string; name: string; phone: string | null; operator: string | null; hint: string; active: boolean; lastSeen: string | null }[];
  alerts: { id: number; text_en: string; text_rw: string | null; created_at: string }[];
  routes: Record<string, { fare: number | null; altCode: string | null }>;
  demoMode: DemoMode;
  stats: { pingsToday: number; tripsToday: number };
}

export interface Stats {
  today: {
    visitors: number;
    views: Partial<Record<string, number>>;
    trips: number;
    conductorTrips: number;
    passengerTrips: number;
    conductorsActive: number;
    sharedMinutes: number;
    alerts: number;
    liveNow: number;
  };
  unread: number;
  days: { day: string; visitors: number; trips: number; plans: number; alerts: number }[];
  top: Partial<Record<"stop" | "park" | "route", { ref: string; n: number }[]>>;
  tripsByRoute: { ref: string; n: number }[];
  conductors: { id: string; name: string; trips: number; minutes: number; lastTrip: string }[];
}

export interface Message {
  id: number;
  at: string;
  kind: "rider" | "conductor" | "partner" | "other";
  name: string;
  contact: string;
  org: string | null;
  body: string;
  locale: string | null;
  page: string | null;
  done: boolean;
}

/** A conductor to create from an inbox message (prefills the form). */
export interface Prefill {
  name: string;
  phone: string;
}

export const ago = (iso: string | null) => {
  if (!iso) return "never";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} d ago`;
};

export const fmtInt = (n: number) => n.toLocaleString("en-US");
export const fmtMinutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`);

export const input = "h-11 rounded-xl border border-line bg-surface px-3 outline-none focus:ring-2 focus:ring-brand";
export const btn = "h-11 rounded-xl bg-brand px-4 font-bold text-brand-ink disabled:opacity-50";
export const btnGhost = "h-9 rounded-lg border border-line px-3 text-sm font-semibold hover:bg-surface-2 disabled:opacity-50";

export function Panel({ title, sub, children, right }: { title: string; sub?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold tracking-tight">{title}</h2>
          {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}
