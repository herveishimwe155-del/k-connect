"use client";
import { useSyncExternalStore } from "react";
import { useApp } from "./store.ts";

const query = "(prefers-color-scheme: dark)";

function subscribe(cb: () => void) {
  const m = window.matchMedia(query);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}

/** Whether the dark theme is in effect (setting, or the phone's preference on Auto). */
export function useDark(): boolean {
  const theme = useApp((s) => s.theme);
  const systemDark = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  return theme === "dark" || (theme === "auto" && systemDark);
}
