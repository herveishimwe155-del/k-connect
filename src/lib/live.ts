"use client";
// Live data: polls the small live-bus snapshot every few seconds while the app is visible,
// and the public config (announcements, fare/code updates, default demo mode) every few minutes.
// Polling a tiny snapshot is cheaper than per-message websockets at launch; see README.
import { estimatedVehicle } from "@/core/demo-sim.ts";
import { pointAt } from "@/core/geo.ts";
import type { NetIndex } from "@/core/network.ts";
import type { Crowding, Vehicle } from "@/core/vehicles.ts";
import { rpc } from "./api.ts";
import { useApp, type DemoMode } from "./store.ts";

const LIVE_MS = 5000;
const LIVE_SAVER_MS = 15000; // data saver: a third of the requests
const CONFIG_MS = 5 * 60 * 1000;

// [id, pattern, along, speed, updated (or departed, for agent rows), source, crowding, riders, plate]
type LiveRow = [string, string, number, number, number, "conductor" | "passenger" | "feed" | "agent", Crowding | null, number, string | null];
interface LiveResponse {
  t: number;
  v: LiveRow[];
}
export interface Announcement {
  id: number;
  en: string;
  rw: string | null;
  fr: string | null;
  sw: string | null;
}
interface ConfigResponse {
  vapid: string | null;
  demoMode: DemoMode;
  alerts: Announcement[];
  routes: Record<string, { fare: number | null; altCode: string | null }>;
}

export function toVehicles(ix: NetIndex, res: LiveResponse, receivedAt: number): Vehicle[] {
  const skew = receivedAt - res.t; // server clock → this phone's clock
  const out: Vehicle[] = [];
  for (const [id, pid, along, speed, updated, source, crowding, riders, plate] of res.v) {
    const g = ix.patterns.get(pid);
    if (!g) continue;
    if (source === "agent") {
      // a departure recorded at the bus park: placed by the usual speed (recomputed every frame in computeFleet)
      const e = estimatedVehicle(g, id, updated + skew, receivedAt, { crowding, plate });
      if (e) out.push(e);
      continue;
    }
    const at = pointAt(g.line, g.cum, along);
    out.push({
      id,
      kind: "live",
      source: source as "conductor" | "passenger" | "feed",
      patternId: pid,
      ref: g.pattern.ref,
      along,
      pos: at.pos,
      heading: at.heading,
      speed,
      updatedAt: updated + skew,
      status: speed < 0.7 ? "atStop" : "moving",
      crowding,
      riders,
      plate,
    });
  }
  return out;
}

// Fare / Ecofleet-code updates from the admin, applied on top of the OpenStreetMap data.
const original = new Map<string, { fare: number | null; altCode: string | null }>();
function applyOverrides(ix: NetIndex, overrides: ConfigResponse["routes"]) {
  for (const r of ix.net.routes) {
    if (!original.has(r.ref)) original.set(r.ref, { fare: r.fare, altCode: r.altCode });
    const base = original.get(r.ref)!;
    const o = overrides[r.ref];
    r.fare = o?.fare ?? base.fare;
    r.altCode = o?.altCode ?? base.altCode;
    if (o?.fare != null) r.fareSource = "K-connect admin";
  }
}

export function startLive(): () => void {
  let liveTimer: ReturnType<typeof setTimeout> | undefined;
  let configTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let inflight: AbortController | null = null;

  const pollLive = async () => {
    clearTimeout(liveTimer);
    if (stopped || document.hidden) return;
    const st = useApp.getState();
    if (st.net && navigator.onLine) {
      inflight?.abort();
      inflight = new AbortController();
      try {
        const res = await rpc<LiveResponse>("kc_live", {}, { signal: inflight.signal });
        const ix = useApp.getState().net;
        if (ix) useApp.getState().set({ live: toVehicles(ix, res, Date.now()), liveFetchedAt: Date.now(), liveError: false });
      } catch (e) {
        if ((e as Error).name !== "AbortError") useApp.getState().set({ liveError: true });
      }
    }
    if (!stopped) liveTimer = setTimeout(pollLive, useApp.getState().dataSaver ? LIVE_SAVER_MS : LIVE_MS);
  };

  const pollConfig = async () => {
    clearTimeout(configTimer);
    if (stopped) return;
    try {
      const cfg = await rpc<ConfigResponse>("kc_config");
      const st = useApp.getState();
      if (st.net) applyOverrides(st.net, cfg.routes ?? {});
      st.set({
        announcements: cfg.alerts ?? [],
        vapidKey: cfg.vapid ?? null,
        configAt: Date.now(),
        ...(st.demoModeChosen ? {} : { demoMode: cfg.demoMode ?? "map" }),
      });
    } catch {
      // keep the last config; try again later
    }
    if (!stopped) configTimer = setTimeout(pollConfig, CONFIG_MS);
  };

  const onVisible = () => {
    if (!document.hidden) pollLive();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", onVisible);
  // network loads asynchronously: start polling as soon as it is there
  const unsub = useApp.subscribe((s, p) => {
    if (s.net && !p.net) {
      pollLive();
      pollConfig();
    }
  });
  if (useApp.getState().net) {
    pollLive();
    pollConfig();
  }

  return () => {
    stopped = true;
    clearTimeout(liveTimer);
    clearTimeout(configTimer);
    inflight?.abort();
    unsub();
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", onVisible);
  };
}
