"use client";
// Anonymous usage counts for the owner's control centre: which kinds of pages are opened, and how
// many phones used K-connect each day. The phone sends a random number it made up; the server keeps
// only a scrambled code of (number + date), so days cannot be linked and nothing points to a person.
// Nothing is sent from development, automated browsers, or browsers that ask not to be tracked.
import { rpc } from "./api.ts";

export type UsageKind = "site" | "map" | "stop" | "park" | "route" | "bus" | "plan" | "routes" | "alert" | "share" | "install";
interface View {
  k: UsageKind;
  r?: string;
}

const KEY = "kc-device";
const FLUSH_MS = 15000;
let queue: View[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

/** The rider can switch counting off in Settings (read straight from the saved settings). */
function countingAllowed(): boolean {
  try {
    return JSON.parse(localStorage.getItem("k-connect-settings") ?? "{}")?.state?.countVisits !== false;
  } catch {
    return true;
  }
}

function enabled(): boolean {
  if (typeof window === "undefined" || process.env.NODE_ENV !== "production") return false;
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (n.webdriver || n.globalPrivacyControl || n.doNotTrack === "1") return false;
  if (!countingAllowed()) return false;
  return !/^(localhost|127\.|\[::1\])/.test(location.hostname);
}

function device(): string | null {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  const views = queue.splice(0, 60);
  queue = [];
  const d = views.length ? device() : null;
  if (d) rpc("kc_usage", { p_device: d, p_views: views }, { keepalive: true }).catch(() => {});
}

export function track(k: UsageKind, r?: string) {
  if (!enabled()) return;
  queue.push(r ? { k, r: r.slice(0, 40) } : { k });
  if (queue.length >= 50) flush();
  else timer ??= setTimeout(flush, FLUSH_MS);
}

/** What a page counts as (driver, agent and admin pages are not counted). */
export function viewForPath(path: string): View | null {
  if (path === "/map") return { k: "map" };
  const m = path.match(/^\/(stop|park|route|bus)\/([^/]+)/);
  if (m) return m[1] === "bus" ? { k: "bus" } : { k: m[1] as UsageKind, r: decodeURIComponent(m[2]) };
  if (path === "/plan" || path === "/go") return { k: "plan" };
  if (path === "/routes") return { k: "routes" };
  if (["/", "/drivers", "/partners", "/privacy", "/terms"].includes(path)) return { k: "site", r: path };
  return null;
}

/** Send what is waiting when the page is hidden or closed; count home-screen launches once. */
export function startUsage(): () => void {
  if (!enabled()) return () => {};
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
  if (standalone) track("install");
  const onHide = () => document.visibilityState === "hidden" && flush();
  document.addEventListener("visibilitychange", onHide);
  window.addEventListener("pagehide", flush);
  return () => {
    document.removeEventListener("visibilitychange", onHide);
    window.removeEventListener("pagehide", flush);
  };
}
