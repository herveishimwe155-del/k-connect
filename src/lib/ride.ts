"use client";
// "I'm on this bus": a rider's phone shares the bus position while they ride.
// Only the bus appears on the map; the server forgets raw positions after 24 h.
import { project } from "@/core/geo.ts";
import type { MessageKey } from "@/i18n/index.ts";
import { rpc, type RpcResult } from "./api.ts";
import { track } from "./usage.ts";
import { useApp } from "./store.ts";

const REPORT_MS = 8000;

export interface Ride {
  token: string;
  tripId: string;
  patternId: string;
  startedAt: number;
}

export type RideNotice = { key: MessageKey; vars?: Record<string, string | number> } | null;

function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((ok, fail) =>
    navigator.geolocation.getCurrentPosition(ok, fail, { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 }),
  );
}

/** Start sharing a bus. `tripId` is the live bus the rider tapped (if any). */
export async function startRide(patternId: string, tripId?: string): Promise<void> {
  const { set, net } = useApp.getState();
  const g = net?.patterns.get(patternId);
  if (!g) return;
  set({ rideNotice: { key: "ride.locating" } });
  let pos: GeolocationPosition;
  try {
    pos = await currentPosition();
  } catch {
    set({ rideNotice: { key: "ride.needLocation" } });
    return;
  }
  const here: [number, number] = [pos.coords.longitude, pos.coords.latitude];
  const pr = project(here, g.line, g.cum);
  if (pr.offset > 150) {
    const m = pr.offset < 1000 ? `${Math.round(pr.offset / 10) * 10} m` : `${(pr.offset / 1000).toFixed(1)} km`;
    set({ rideNotice: { key: "ride.tooFar", vars: { m } } });
    return;
  }
  try {
    const r = await rpc<RpcResult>("kc_ride_start", {
      p_pattern: patternId,
      p_lat: here[1],
      p_lon: here[0],
      p_trip: tripId && /^[0-9a-f-]{36}$/.test(tripId) ? tripId : null,
    });
    if (!r.ok) {
      const key: MessageKey = r.error === "too_far" ? "ride.tooFar" : r.error === "too_many_attempts" ? "ride.busy" : "cond.error";
      set({ rideNotice: { key, vars: { m: `${r.offset ?? "?"} m` } } });
      return;
    }
    set({ ride: { token: String(r.token), tripId: String(r.tripId), patternId, startedAt: Date.now() }, rideNotice: { key: "ride.thanks" } });
    track("share");
  } catch {
    set({ rideNotice: { key: "cond.error" } });
  }
}

export async function stopRide(notice: RideNotice = { key: "ride.stopped" }) {
  const { ride, set } = useApp.getState();
  set({ ride: null, rideNotice: notice });
  if (ride) {
    try {
      await rpc("kc_ride_end", { p_token: ride.token }, { keepalive: true });
    } catch {}
  }
}

const STOP_NOTICES: Record<string, MessageKey> = {
  arrived: "ride.arrived",
  left_route: "ride.left",
  trip_ended: "ride.ended",
  expired: "ride.stopped",
};

/** Runs for the whole app: while a ride is active, watch GPS and report every few seconds. */
export function startRideLoop(): () => void {
  let watchId: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lock: WakeLockSentinel | null = null;
  let latest: GeolocationPosition | null = null;
  let sent = 0;

  const report = async () => {
    const { ride, set } = useApp.getState();
    if (!ride) return;
    if (latest && latest.timestamp > sent && navigator.onLine) {
      try {
        const r = await rpc<RpcResult>("kc_ride_report", {
          p_token: ride.token,
          p_lat: latest.coords.latitude,
          p_lon: latest.coords.longitude,
          p_accuracy: Math.round(latest.coords.accuracy),
          p_speed: latest.coords.speed != null && !Number.isNaN(latest.coords.speed) ? latest.coords.speed : null,
        });
        sent = latest.timestamp;
        if (r.stop) {
          set({ ride: null, rideNotice: { key: STOP_NOTICES[String(r.reason)] ?? "ride.stopped" } });
          return;
        }
        if (r.tripId && r.tripId !== ride.tripId) set({ ride: { ...ride, tripId: String(r.tripId) } });
      } catch {
        // offline: try again next round
      }
    }
    timer = setTimeout(report, REPORT_MS);
  };

  const begin = async () => {
    if (watchId != null || !navigator.geolocation) return;
    watchId = navigator.geolocation.watchPosition(
      (p) => (latest = p),
      () => {},
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 },
    );
    try {
      lock = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {}
    timer = setTimeout(report, 1500);
  };
  const end = () => {
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    clearTimeout(timer);
    lock?.release().catch(() => {});
    lock = null;
    latest = null;
  };

  if (useApp.getState().ride) begin();
  const unsub = useApp.subscribe((s, p) => {
    if (s.ride && !p.ride) begin();
    if (!s.ride && p.ride) end();
  });
  const onVis = async () => {
    if (!document.hidden && useApp.getState().ride && !lock) {
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {}
    }
  };
  document.addEventListener("visibilitychange", onVis);
  return () => {
    end();
    unsub();
    document.removeEventListener("visibilitychange", onVis);
  };
}
