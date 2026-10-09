"use client";
import { indexNetwork } from "@/core/network.ts";
import type { Network } from "@/core/types.ts";
import { useApp } from "./store.ts";

let loading: Promise<void> | null = null;

/** Load public/data/network.json once (the service worker keeps a copy for offline use). */
export function ensureNetwork(): Promise<void> {
  if (useApp.getState().net) return Promise.resolve();
  loading ??= fetch("/data/network.json")
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Network>;
    })
    .then((n) => useApp.getState().set({ net: indexNetwork(n), netError: false }))
    .catch((e) => {
      console.error("[network] could not load the bus network", e);
      useApp.getState().set({ netError: true });
      loading = null;
    });
  return loading;
}
