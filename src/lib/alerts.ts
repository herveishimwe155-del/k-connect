"use client";
// Arrival alerts on this phone: browser push subscription + K-connect alert subscriptions.
import { b64uDecode } from "@/core/webpush.ts";
import { rpc, SUPABASE_URL, type RpcResult } from "./api.ts";
import { track } from "./usage.ts";
import { useApp } from "./store.ts";

export interface ActiveAlert {
  id: number;
  patternId: string;
  k: number;
  minutes: number;
  endpoint: string;
  expiresAt: number;
}

export type AlertSupport = "ok" | "unsupported" | "ios-install" | "denied";

export function alertSupport(): AlertSupport {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
  if (ios && !standalone) return "ios-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

async function pushSubscription(vapid: string): Promise<PushSubscription> {
  const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uDecode(vapid) as BufferSource });
}

/** Turn on an alert for pattern stop k. Returns an error message key, or null on success. */
export async function addAlert(patternId: string, k: number, minutes: number): Promise<"alert.failed" | "alert.denied" | "alert.notReady" | null> {
  const { vapidKey, locale, set } = useApp.getState();
  if (!vapidKey) return "alert.notReady";
  try {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return "alert.denied";
    const sub = await pushSubscription(vapidKey);
    const json = sub.toJSON();
    const r = await rpc<RpcResult>("kc_alert_subscribe", { p_sub: json, p_pattern: patternId, p_stop_k: k, p_minutes: minutes, p_lang: locale ?? "en" });
    if (!r.ok) return "alert.failed";
    const alert: ActiveAlert = { id: Number(r.id), patternId, k, minutes, endpoint: sub.endpoint, expiresAt: Date.now() + 2 * 3600 * 1000 };
    set({ alerts: [...useApp.getState().alerts.filter((a) => !(a.patternId === patternId && a.k === k)), alert] });
    track("alert");
    // a confirmation notification proves alerts work on this phone
    fetch(`${SUPABASE_URL}/functions/v1/kc-alerts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: alert.id, endpoint: alert.endpoint }),
    }).catch(() => {});
    return null;
  } catch {
    return "alert.failed";
  }
}

export async function removeAlert(a: ActiveAlert) {
  const { set } = useApp.getState();
  set({ alerts: useApp.getState().alerts.filter((x) => x.id !== a.id) });
  try {
    await rpc("kc_alert_cancel", { p_id: a.id, p_endpoint: a.endpoint });
  } catch {}
}
