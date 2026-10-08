"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
/** false while server-rendered HTML is being hydrated, true afterwards (for clock- or storage-dependent text). */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
