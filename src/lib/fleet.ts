"use client";
import { useEffect, useMemo, useState } from "react";
import { demoVehicles, estimatedVehicle } from "@/core/demo-sim.ts";
import type { NetIndex } from "@/core/network.ts";
import { LIVE_STALE_MS, LIVE_SUPPRESSES_DEMO_MS, type Vehicle } from "@/core/vehicles.ts";
import { useApp, type DemoMode } from "./store.ts";

export interface Fleet {
  /** every bus to draw on the map */
  all: Vehicle[];
  /** buses allowed to give minutes on boards (live, plus demo in showcase mode) */
  timed: Vehicle[];
  live: Vehicle[];
  /** buses a bus park agent saw leave (position from the usual speed) */
  estimated: Vehicle[];
  demo: Vehicle[];
}

export function computeFleet(ix: NetIndex | null, live: Vehicle[], demoMode: DemoMode, now: number): Fleet {
  if (!ix) return { all: [], timed: [], live: [], estimated: [], demo: [] };
  const gps = live.filter((v) => v.kind === "live");
  const fresh = gps.filter((v) => now - v.updatedAt < LIVE_STALE_MS);
  const estimated = live.flatMap((v) => {
    const g = v.kind === "estimated" && v.departs != null ? ix.patterns.get(v.patternId) : undefined;
    const e = g ? estimatedVehicle(g, v.id, v.departs!, now, { crowding: v.crowding, plate: v.plate }) : null;
    return e ? [e] : [];
  });
  // real buses (GPS or recorded departures) replace the simulated ones on their route direction
  const suppress = new Set([...gps.filter((v) => now - v.updatedAt < LIVE_SUPPRESSES_DEMO_MS), ...estimated].map((v) => v.patternId));
  const demo = demoMode === "off" ? [] : demoVehicles(ix, now, suppress);
  const real = [...fresh, ...estimated];
  return {
    all: [...real, ...demo],
    timed: demoMode === "showcase" ? [...real, ...demo] : real,
    live: fresh,
    estimated,
    demo,
  };
}

/** Current time, refreshed every `ms` while the page is visible. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      setNow(Date.now());
      id = setInterval(() => setNow(Date.now()), ms);
    };
    const stop = () => clearInterval(id);
    const onVis = () => (document.hidden ? stop() : start());
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [ms]);
  return now;
}

/** The fleet, recomputed every `ms`. */
export function useFleet(ms = 1000): { fleet: Fleet; now: number } {
  const now = useNow(ms);
  const ix = useApp((s) => s.net);
  const live = useApp((s) => s.live);
  const demoMode = useApp((s) => s.demoMode);
  const fleet = useMemo(() => computeFleet(ix, live, demoMode, now), [ix, live, demoMode, now]);
  return { fleet, now };
}
