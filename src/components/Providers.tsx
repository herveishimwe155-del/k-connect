"use client";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { startLive } from "@/lib/live.ts";
import { ensureNetwork } from "@/lib/network-client.ts";
import { startRideLoop } from "@/lib/ride.ts";
import { detectLocale, useApp } from "@/lib/store.ts";
import { startUsage, track, viewForPath } from "@/lib/usage.ts";

/** Anonymous page counts for the owner's control centre (see lib/usage.ts). */
function UsageCounter() {
  const path = usePathname();
  useEffect(() => startUsage(), []);
  useEffect(() => {
    const v = viewForPath(path);
    if (v) track(v.k, v.r);
  }, [path]);
  return null;
}

export default function Providers({ children }: { children: ReactNode }) {
  const locale = useApp((s) => s.locale);
  const theme = useApp((s) => s.theme);
  const set = useApp((s) => s.set);

  useEffect(() => {
    if (!useApp.getState().locale) set({ locale: detectLocale() });
    // computers (usually on wifi) get the satellite photos by default; phones keep the lighter map
    if (!useApp.getState().lookChosen && window.innerWidth >= 1024) set({ mapStyle: "satellite" });
    ensureNetwork();
    const stopLive = startLive();
    const stopRideLoop = startRideLoop();
    const on = () => set({ online: navigator.onLine });
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    return () => {
      stopLive();
      stopRideLoop();
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, [set]);

  useEffect(() => {
    document.documentElement.lang = locale ?? "en";
  }, [locale]);

  useEffect(() => {
    const el = document.documentElement;
    if (theme === "auto") el.removeAttribute("data-theme");
    else el.setAttribute("data-theme", theme);
  }, [theme]);

  return (
    <>
      <UsageCounter />
      {children}
    </>
  );
}
