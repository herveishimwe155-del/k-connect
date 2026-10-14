"use client";
// Live data: polls the small live-bus snapshot every few seconds while the app is visible,
// and the public config (announcements, fare/code updates, default demo mode) every few minutes.
// Polling a tiny snapshot is cheaper than per-message websockets at launch; see README.
import { toVehicles, type LiveResponse } from "@/core/live-feed.ts";
import type { NetIndex } from "@/core/network.ts";
import { rpc } from "./api.ts";
import { useApp, type DemoMode } from "./store.ts";

const LIVE_MS = 5000;
const LIVE_SAVER_MS = 15000; // data saver: a third of the requests
const CONFIG_MS = 5 * 60 * 1000;

export interface Announcement {
  id: number;
  en: string;
  rw: string | null;
  fr: string | null;
  sw: string | null;
}
export { toVehicles };

interface ConfigResponse {
  vapid: string | null;
  demoMode: DemoMode;
  alerts: Announcement[];
  routes: Record<string, { fare: number | null; altCode: string | null }>;
}

// Fare / Ecofleet-code updates from the admin, applied on top of the OpenStreetMap data.
const original = new Map<string, { fare: number | null; altCode: string | null }>();
function applyOverrides(ix: NetIndex, overrides: ConfigResponse["routes"]) {
  for (const r of ix.net.routes) {
    if (!original.has(r.ref)) original.set(r.ref, { fare: r.fare, altCode: r.altCode });
    const base = original.get(r.ref)!;
    const o = overrides[r.ref];
    // fares are RURA's distance-based fares (src/core/fares.ts); only the Ecofleet code can be changed
    r.altCode = o?.altCode ?? base.altCode;
  }
}

// With many riders, the snapshot comes through the website's shared 3-second cache (app/api/live);
// if that ever fails, the phone asks the database directly.
const VIA_SITE = process.env.NEXT_PUBLIC_LIVE_VIA_SITE === "1";
async function fetchLive(signal: AbortSignal): Promise<LiveResponse> {
  if (VIA_SITE) {
    try {
      const res = await fetch("/api/live", { signal });
      if (res.ok) return (await res.json()) as LiveResponse;
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
    }
  }
  return rpc<LiveResponse>("kc_live", {}, { signal });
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
        const res = await fetchLive(inflight.signal);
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
