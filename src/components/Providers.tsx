"use client";
import { usePathname } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { startErrorReports } from "@/lib/errors.ts";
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
  const textSize = useApp((s) => s.textSize);
  const reduceMotion = useApp((s) => s.reduceMotion);
  const set = useApp((s) => s.set);

  useEffect(() => {
    if (!useApp.getState().locale) set({ locale: detectLocale() });
    // computers (usually on wifi) get the satellite photos by default; phones keep the lighter map
    if (!useApp.getState().lookChosen && window.innerWidth >= 1024) set({ mapStyle: "satellite" });
    ensureNetwork();
    const stopLive = startLive();
    const stopRideLoop = startRideLoop();
    const stopErrors = startErrorReports();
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
      stopErrors();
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
    // the phone's status bar follows the chosen look too, not only the phone's own setting
    for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      const dark = theme === "dark" || (theme === "auto" && (m.media ?? "").includes("dark"));
      m.content = dark ? "#000000" : "#ffffff";
    }
  }, [theme]);

  // everything is sized in rem, so one root size scales the whole app
  useEffect(() => {
    document.documentElement.style.fontSize = textSize === "large" ? "112.5%" : "";
  }, [textSize]);

  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduceMotion);
  }, [reduceMotion]);

  return (
    <>
      <UsageCounter />
      {children}
    </>
  );
}
