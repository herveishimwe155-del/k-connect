"use client";
// The conductor's phone: sign in once with a code, choose route + direction + plate, then the
// phone sends its GPS position every 5 seconds while the screen stays on.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cumulative, haversine, pointAt, type LngLat } from "@/core/geo.ts";
import { nextStopIndex } from "@/core/eta.ts";
import type { Crowding } from "@/core/vehicles.ts";
import { LOCALES, LOCALE_NAMES } from "@/i18n/index.ts";
import { rpc, type RpcResult } from "@/lib/api.ts";
import { fmtAge } from "@/lib/format.ts";
import { useNow } from "@/lib/fleet.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconUsers } from "../icons.tsx";
import { RouteChip } from "../ui.tsx";

const TOKEN_KEY = "k-connect-conductor";
const PREFS_KEY = "k-connect-conductor-prefs";
const SEND_MS = 5000;

const store = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string | null) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {}
  },
};

type Fix = { lat: number; lon: number; accuracy: number; speed: number | null; at: number };
type Trip = { id: string; pattern: string; plate: string | null; crowding: Crowding | null };

const noop = () => () => {};

/** Keep the screen on during a trip. Returns false when the phone can't (then we warn the conductor). */
function useWakeLock(active: boolean): boolean {
  const hasApi = useSyncExternalStore(noop, () => "wakeLock" in navigator, () => true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active || !hasApi) return;
    let lock: WakeLockSentinel | null = null;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        setFailed(true);
      }
    };
    acquire();
    const onVis = () => !document.hidden && acquire();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      lock?.release().catch(() => {});
    };
  }, [active, hasApi]);
  return hasApi && !failed;
}

// This component only renders in the browser (see ./index.tsx), so reading storage up front is safe.
const readPrefs = () => JSON.parse(store.get(PREFS_KEY) ?? "{}") as { ref?: string; pattern?: string; plate?: string };

export default function ConductorApp() {
  const t = useT();
  const ix = useApp((s) => s.net);
  const locale = useApp((s) => s.locale) ?? "en";
  const set = useApp((s) => s.set);
  const now = useNow(1000);
  const [prefs] = useState(readPrefs);
  const [savedToken] = useState(() => store.get(TOKEN_KEY));
  const [token, setToken] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [trip, setTrip] = useState<Trip | null>(null);
  const [checking, setChecking] = useState(!!savedToken);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [routeRef, setRouteRef] = useState(prefs.ref ?? "");
  const [patternId, setPatternId] = useState(prefs.pattern ?? "");
  const [plate, setPlate] = useState(prefs.plate ?? "");
  const [fix, setFix] = useState<Fix | null>(null);
  const [lastSent, setLastSent] = useState(0);
  const [offRoute, setOffRoute] = useState(false);
  const [along, setAlong] = useState<number | null>(null);
  const [gpsDenied, setGpsDenied] = useState(false);
  const [ended, setEnded] = useState(false);
  const [replay] = useState(() => /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("replay"));
  const fixRef = useRef<Fix | null>(null);
  const sentAt = useRef(0);
  const wakeOk = useWakeLock(!!trip);

  // check the saved session (and resume an unfinished trip)
  useEffect(() => {
    const tok = savedToken;
    if (!tok) return;
    rpc<RpcResult>("kc_conductor_me", { p_token: tok })
      .then((r) => {
        if (r.ok) {
          setToken(tok);
          setName(String(r.name));
          if (r.trip) setTrip(r.trip as Trip);
        } else store.set(TOKEN_KEY, null);
      })
      .catch(() => setToken(tok)) // offline: keep the saved session
      .finally(() => setChecking(false));
  }, [savedToken]);

  const route = ix?.routes.get(routeRef);
  const patterns = useMemo(() => (route ? route.patterns.map((id) => ix!.patterns.get(id)!) : []), [route, ix]);
  const activeG = trip ? ix?.patterns.get(trip.pattern) : undefined;

  // pick the direction that starts nearest to the conductor, if they haven't chosen
  useEffect(() => {
    if (!patterns.length || patterns.some((g) => g.pattern.id === patternId)) return;
    const here: LngLat | null = fixRef.current ? [fixRef.current.lon, fixRef.current.lat] : null;
    const best = here ? [...patterns].sort((a, b) => haversine(here, a.line[0]) - haversine(here, b.line[0]))[0] : patterns[0];
    setPatternId(best.pattern.id);
  }, [patterns, patternId]);

  // GPS: real, or a simulated drive along the route on localhost (?replay)
  useEffect(() => {
    if (!token) return;
    if (replay) {
      if (!activeG) return;
      const cum = cumulative(activeG.line);
      let d = Number(new URLSearchParams(location.search).get("from") ?? 0);
      const id = setInterval(() => {
        d = Math.min(d + 9 * 1, cum[cum.length - 1]); // 9 m/s ≈ 32 km/h
        const [lon, lat] = pointAt(activeG.line, cum, d).pos;
        const f = { lat: lat + (Math.random() - 0.5) * 0.00008, lon: lon + (Math.random() - 0.5) * 0.00008, accuracy: 8, speed: 9, at: Date.now() };
        fixRef.current = f;
        setFix(f);
      }, 1000);
      return () => clearInterval(id);
    }
    if (!navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const f = {
          lat: p.coords.latitude,
          lon: p.coords.longitude,
          accuracy: p.coords.accuracy,
          speed: p.coords.speed != null && !Number.isNaN(p.coords.speed) ? p.coords.speed : null,
          at: p.timestamp,
        };
        fixRef.current = f;
        setFix(f);
        setGpsDenied(false);
      },
      (e) => {
        if (e.code === e.PERMISSION_DENIED) setGpsDenied(true);
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [token, replay, activeG]);

  const signOut = useCallback(() => {
    store.set(TOKEN_KEY, null);
    setToken(null);
    setTrip(null);
    setMsg(t("cond.signedOut"));
  }, [t]);

  // send the newest position every 5 s while a trip is running
  useEffect(() => {
    if (!token || !trip) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const send = async () => {
      const f = fixRef.current;
      if (f && f.at > sentAt.current && navigator.onLine) {
        try {
          const r = await rpc<RpcResult>("kc_trip_report", {
            p_token: token,
            p_trip: trip.id,
            p_lat: f.lat,
            p_lon: f.lon,
            p_accuracy: Math.round(f.accuracy),
            p_speed: f.speed,
          });
          if (r.ok) {
            sentAt.current = f.at;
            setLastSent(Date.now());
            setOffRoute(!!r.offRoute);
            if (typeof r.along === "number") setAlong(r.along);
          } else if (r.error === "signed_out") return signOut();
          else if (r.error === "trip_ended") {
            setTrip(null);
            setEnded(true);
            return;
          }
        } catch {
          // offline or server busy: the next round sends the newest position
        }
      }
      if (!stop) timer = setTimeout(send, SEND_MS);
    };
    send();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [token, trip, signOut]);

  const signIn = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await rpc<RpcResult>("kc_conductor_login", { p_code: code });
      if (r.ok) {
        store.set(TOKEN_KEY, String(r.token));
        setToken(String(r.token));
        setName(String(r.name));
        setCode("");
      } else setMsg(r.error === "too_many_attempts" ? t("cond.tooMany") : t("cond.badCode"));
    } catch {
      setMsg(t("cond.error"));
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (!token || !patternId) return;
    setBusy(true);
    setMsg(null);
    setEnded(false);
    store.set(PREFS_KEY, JSON.stringify({ ref: routeRef, pattern: patternId, plate }));
    try {
      const r = await rpc<RpcResult>("kc_trip_start", { p_token: token, p_pattern: patternId, p_plate: plate });
      if (r.ok) {
        sentAt.current = 0;
        setAlong(null);
        setOffRoute(false);
        setTrip({ id: String(r.tripId), pattern: patternId, plate: plate || null, crowding: null });
      } else if (r.error === "signed_out") signOut();
      else setMsg(t("cond.error"));
    } catch {
      setMsg(t("cond.error"));
    } finally {
      setBusy(false);
    }
  };

  const setCrowding = async (level: Crowding) => {
    if (!token || !trip) return;
    setTrip({ ...trip, crowding: level });
    try {
      await rpc("kc_trip_crowding", { p_token: token, p_trip: trip.id, p_level: level });
    } catch {}
  };

  const end = async () => {
    if (!token || !trip || !window.confirm(t("cond.endConfirm"))) return;
    try {
      await rpc("kc_trip_end", { p_token: token, p_trip: trip.id });
    } catch {}
    setTrip(null);
    setEnded(true);
  };

  const langPicker = (
    <div className="flex flex-wrap justify-center gap-1.5">
      {LOCALES.map((l) => (
        <button key={l} type="button" onClick={() => set({ locale: l })} className={`rounded-full px-3 py-1 text-sm ${locale === l ? "bg-brand text-brand-ink" : "bg-surface-2 text-muted"}`}>
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </div>
  );

  const shell = (children: React.ReactNode) => (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-bg px-4 pt-6 pb-[max(env(safe-area-inset-bottom),24px)]">
      <header className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand text-lg font-black text-brand-ink">K</div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-extrabold">K-connect · {t("cond.title")}</h1>
          {name && <p className="text-sm text-muted">{t("cond.hello", { name })}</p>}
        </div>
      </header>
      {children}
    </main>
  );

  if (checking || !ix) return shell(<p className="text-muted">{t("common.loading")}</p>);

  // ---- sign in ----
  if (!token) {
    return shell(
      <>
        <p className="text-muted">{t("cond.intro")}</p>
        <label className="flex flex-col gap-2">
          <span className="font-bold">{t("cond.code")}</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="XXXX-XXXX"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            className="h-14 rounded-2xl border border-line bg-surface px-4 text-center text-2xl font-bold tracking-[0.2em] outline-none focus:ring-2 focus:ring-brand"
          />
          <span className="text-sm text-muted">{t("cond.codeHelp")}</span>
        </label>
        {msg && <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-demo">{msg}</p>}
        <button type="button" disabled={busy || code.replace(/[^A-Z0-9]/g, "").length < 8} onClick={signIn} className="h-14 rounded-2xl bg-brand text-lg font-extrabold text-brand-ink disabled:opacity-50">
          {t("cond.signIn")}
        </button>
        <div className="mt-auto">{langPicker}</div>
      </>,
    );
  }

  // ---- on a trip ----
  if (trip && activeG) {
    const k = along != null ? nextStopIndex(activeG, along) : null;
    const next = k != null ? ix.net.stops[activeG.pattern.stops[k]] : null;
    const age = lastSent ? now - lastSent : null;
    const healthy = age != null && age < 20000 && !offRoute;
    return shell(
      <>
        {replay && <p className="rounded-xl bg-demo-soft p-2 text-center text-sm font-bold text-demo">{t("cond.testMode")}</p>}
        <section className={`rounded-3xl p-5 text-center ${healthy ? "bg-live-soft" : "bg-surface"} border border-line`}>
          <div className="flex items-center justify-center gap-2">
            <RouteChip route={activeG.route} size="lg" />
            <span className="text-xl font-extrabold">→ {activeG.pattern.to}</span>
          </div>
          {trip.plate && <p className="mt-1 text-sm font-semibold text-muted">{trip.plate}</p>}
          <p className={`mt-4 flex items-center justify-center gap-2 text-lg font-extrabold ${healthy ? "text-live" : "text-muted"}`}>
            {healthy && <span className="live-dot" />}
            {fix ? t("cond.sharing") : t("cond.waitingGps")}
          </p>
          {age != null && <p className="text-sm text-muted">{t("cond.lastSent", { t: fmtAge(t, age) })}</p>}
          {next && !offRoute && (
            <p className="mt-3 text-sm">
              {t("cond.nextStop")}: <strong>{next.name}</strong>
            </p>
          )}
        </section>
        {offRoute && <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-demo">{t("cond.offRoute", { ref: activeG.pattern.ref })}</p>}
        {gpsDenied && <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-danger">{t("cond.locationDenied")}</p>}
        {typeof navigator !== "undefined" && !navigator.onLine && <p className="rounded-xl bg-surface-2 p-3 text-sm">{t("cond.offlineNote")}</p>}

        <h2 className="mt-2 flex items-center gap-2 font-bold">
          <IconUsers size={18} /> {t("cond.howFull")}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {(["many", "some", "full"] as const).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCrowding(c)}
              aria-pressed={trip.crowding === c}
              className={`h-20 rounded-2xl border-2 px-2 text-sm font-extrabold ${
                trip.crowding === c ? (c === "full" ? "border-danger bg-danger text-white" : c === "some" ? "border-demo bg-demo text-white" : "border-live bg-live text-white") : "border-line bg-surface"
              }`}
            >
              {t(`crowd.${c}`)}
            </button>
          ))}
        </div>
        <p className="text-center text-sm text-muted">{wakeOk ? t("cond.keepOpen") : t("cond.keepOpenNoWake")}</p>
        <button type="button" onClick={end} className="mt-auto h-14 rounded-2xl border-2 border-danger text-lg font-extrabold text-danger">
          {t("cond.end")}
        </button>
      </>,
    );
  }

  // ---- choose route & start ----
  const routes = ix.net.routes;
  return shell(
    <>
      {ended && <p className="rounded-xl bg-live-soft p-3 text-center font-bold text-live">{t("cond.tripEnded")}</p>}
      {msg && <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-demo">{msg}</p>}
      <label className="flex flex-col gap-2">
        <span className="font-bold">{t("cond.route")}</span>
        <select
          value={routeRef}
          onChange={(e) => {
            setRouteRef(e.target.value);
            setPatternId("");
          }}
          className="h-14 rounded-2xl border border-line bg-surface px-3 text-lg font-semibold"
        >
          <option value="">—</option>
          {routes.map((r) => (
            <option key={r.ref} value={r.ref}>
              {r.ref} · {r.name}
            </option>
          ))}
        </select>
      </label>
      {patterns.length > 0 && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 font-bold">{t("cond.direction")}</legend>
          {patterns.map((g) => (
            <button
              key={g.pattern.id}
              type="button"
              onClick={() => setPatternId(g.pattern.id)}
              aria-pressed={patternId === g.pattern.id}
              className={`h-14 rounded-2xl border-2 px-4 text-left font-bold ${patternId === g.pattern.id ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface"}`}
            >
              {g.pattern.from} → {g.pattern.to}
            </button>
          ))}
        </fieldset>
      )}
      <label className="flex flex-col gap-2">
        <span className="font-bold">{t("cond.plate")}</span>
        <input
          value={plate}
          onChange={(e) => setPlate(e.target.value.toUpperCase())}
          placeholder={t("cond.platePh")}
          autoCapitalize="characters"
          maxLength={20}
          className="h-14 rounded-2xl border border-line bg-surface px-4 text-lg font-semibold outline-none focus:ring-2 focus:ring-brand"
        />
      </label>
      {gpsDenied && <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-danger">{t("cond.locationDenied")}</p>}
      <button type="button" disabled={busy || !patternId} onClick={start} className="h-16 rounded-2xl bg-live text-xl font-extrabold text-white disabled:opacity-50">
        {t("cond.start")}
      </button>
      <div className="mt-auto flex flex-col gap-3">
        {langPicker}
        <button type="button" onClick={signOut} className="text-sm text-muted underline">
          {t("cond.signOut")}
        </button>
      </div>
    </>,
  );
}
