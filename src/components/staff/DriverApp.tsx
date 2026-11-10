"use client";
// The driver's dashboard, hands-free: sign in once, at the bus park choose route + direction + plate and
// tap Start trip, then put the phone in its holder. The phone sends its GPS position every 5 seconds;
// the trip ends by itself at the last stop. Nothing needs touching while driving.
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { nextStopIndex } from "@/core/eta.ts";
import { cumulative, haversine, pointAt, type LngLat } from "@/core/geo.ts";
import { rpc, type RpcResult } from "@/lib/api.ts";
import { useNow } from "@/lib/fleet.ts";
import { fmtAge, fmtClock } from "@/lib/format.ts";
import { useApp, useT } from "@/lib/store.ts";
import { RouteChip } from "../ui.tsx";
import LocationHelp from "./LocationHelp.tsx";
import { CodeSignIn, LanguagePicker, StaffShell, storage, TOKEN_KEY, type Me } from "./common.tsx";

const PREFS_KEY = "k-connect-conductor-prefs";
const SEND_MS = 5000;
/** within this many metres of the last stop, the trip ends by itself */
const END_M = 80;

type Fix = { lat: number; lon: number; accuracy: number; speed: number | null; at: number };
/** endK: the stop where the driver said the bus stops (null = the end of the route) */
type Trip = { id: string; pattern: string; plate: string | null; endK?: number | null };

const noop = () => () => {};

/** Keep the screen on during a trip. Returns false when the phone can't (then the driver is told). */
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
const readPrefs = () => JSON.parse(storage.get(PREFS_KEY) ?? "{}") as { ref?: string; pattern?: string; plate?: string };
const field = "h-14 rounded-2xl border border-card-line bg-card px-4 text-lg font-semibold outline-none focus:ring-2 focus:ring-brand";

export default function DriverApp() {
  const t = useT();
  const router = useRouter();
  const ix = useApp((s) => s.net);
  const now = useNow(1000);
  const [prefs] = useState(readPrefs);
  const [savedToken] = useState(() => storage.get(TOKEN_KEY));
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [checking, setChecking] = useState(!!savedToken);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [routeRef, setRouteRef] = useState(prefs.ref ?? "");
  const [patternId, setPatternId] = useState(prefs.pattern ?? "");
  const [plate, setPlate] = useState(prefs.plate ?? "");
  // where this bus stops: the end of the route unless the driver picks an earlier stop
  const [endK, setEndK] = useState<number | null>(null);
  const [changingEnd, setChangingEnd] = useState(false);
  const [fix, setFix] = useState<Fix | null>(null);
  const [lastSent, setLastSent] = useState(0);
  const [offRoute, setOffRoute] = useState(false);
  const [along, setAlong] = useState<number | null>(null);
  const [gpsDenied, setGpsDenied] = useState(false);
  // bumped by "Try again" (or when the phone allows location again) to restart the GPS watch
  const [gpsTry, setGpsTry] = useState(0);
  const retryGps = useCallback(() => {
    setGpsDenied(false);
    setGpsTry((n) => n + 1);
  }, []);
  // the page notices by itself when location is allowed again in the settings
  useEffect(() => {
    let st: PermissionStatus | null = null;
    const onChange = () => st?.state === "granted" && retryGps();
    navigator.permissions
      ?.query({ name: "geolocation" as PermissionName })
      .then((p) => {
        st = p;
        p.addEventListener("change", onChange);
      })
      .catch(() => {});
    const onVisible = () => !document.hidden && navigator.permissions?.query({ name: "geolocation" as PermissionName }).then((p) => p.state === "granted" && retryGps()).catch(() => {});
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      st?.removeEventListener("change", onChange);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [retryGps]);
  const [ended, setEnded] = useState<{ arrived: boolean; pattern: string } | null>(null);
  const [replay] = useState(() => /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && new URLSearchParams(location.search).has("replay"));
  const fixRef = useRef<Fix | null>(null);
  const sentAt = useRef(0);
  const wakeOk = useWakeLock(!!trip);

  const loadMe = useCallback(async (tok: string) => {
    const r = await rpc<Me>("kc_conductor_me", { p_token: tok });
    if (r.ok) {
      setMe(r);
      if (r.role === "agent") {
        setMsg(t("drv.isAgent"));
        router.replace("/agent");
      }
    }
    return r;
  }, [router, t]);

  // check the saved session (and resume an unfinished trip)
  useEffect(() => {
    const tok = savedToken;
    if (!tok) return;
    rpc<Me>("kc_conductor_me", { p_token: tok })
      .then((r) => {
        if (!r.ok) return storage.set(TOKEN_KEY, null);
        if (r.role === "agent") return router.replace("/agent");
        setMe(r);
        setToken(tok);
        if (r.trip) setTrip({ id: r.trip.id, pattern: r.trip.pattern, plate: r.trip.plate });
      })
      .catch(() => setToken(tok)) // offline: keep the saved session
      .finally(() => setChecking(false));
  }, [savedToken, router]);

  const route = ix?.routes.get(routeRef);
  const patterns = useMemo(() => (route ? route.patterns.map((id) => ix!.patterns.get(id)!) : []), [route, ix]);
  const activeG = trip ? ix?.patterns.get(trip.pattern) : undefined;

  // pick the direction that starts nearest to the driver, if they haven't chosen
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
        d = Math.min(d + 9, cum[cum.length - 1]); // 9 m/s ≈ 32 km/h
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
  }, [token, replay, activeG, gpsTry]);

  const signOut = useCallback(() => {
    storage.set(TOKEN_KEY, null);
    setToken(null);
    setTrip(null);
    setMe(null);
    setMsg(t("cond.signedOut"));
  }, [t]);

  const finish = useCallback(
    async (arrived: boolean) => {
      if (!token || !trip) return;
      try {
        await rpc("kc_trip_end", { p_token: token, p_trip: trip.id });
      } catch {}
      setEnded({ arrived, pattern: trip.pattern });
      setTrip(null);
      loadMe(token).catch(() => {});
    },
    [token, trip, loadMe],
  );

  // send the newest position every 5 s while a trip is running; end by itself at the last stop
  useEffect(() => {
    if (!token || !trip) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const g = ix?.patterns.get(trip.pattern);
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
            if (typeof r.along === "number") {
              setAlong(r.along);
              const endAt = g ? (trip.endK != null ? g.pattern.dists[trip.endK] : g.pattern.length) : Infinity;
              if (g && !r.offRoute && r.along >= endAt - END_M) return finish(true);
            }
          } else if (r.error === "signed_out") return signOut();
          else if (r.error === "trip_ended") {
            setTrip(null);
            setEnded({ arrived: false, pattern: trip.pattern });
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
  }, [token, trip, signOut, finish, ix]);

  const setFinalStop = async (k: number | null) => {
    if (!token || !trip) return;
    setChangingEnd(false);
    const r = await rpc<RpcResult>("kc_trip_set_end", { p_token: token, p_trip: trip.id, p_end_k: k }).catch(() => ({ ok: false }) as RpcResult);
    if (r.ok) setTrip({ ...trip, endK: k });
    else setMsg(t("cond.error"));
  };

  const start = async (pid = patternId, plateNow = plate, endNow: number | null = pid === patternId ? endK : null) => {
    if (!token || !pid) return;
    setBusy(true);
    setMsg(null);
    setEnded(null);
    const g = ix?.patterns.get(pid);
    storage.set(PREFS_KEY, JSON.stringify({ ref: g?.pattern.ref ?? routeRef, pattern: pid, plate: plateNow }));
    try {
      const r = await rpc<RpcResult>("kc_trip_start", { p_token: token, p_pattern: pid, p_plate: plateNow });
      if (r.ok) {
        sentAt.current = 0;
        setAlong(null);
        setOffRoute(false);
        if (endNow != null) await rpc("kc_trip_set_end", { p_token: token, p_trip: String(r.tripId), p_end_k: endNow }).catch(() => {});
        setTrip({ id: String(r.tripId), pattern: pid, plate: plateNow || null, endK: endNow });
      } else if (r.error === "signed_out") signOut();
      else if (r.error === "not_driver") router.replace("/agent");
      else setMsg(t("cond.error"));
    } catch {
      setMsg(t("cond.error"));
    } finally {
      setBusy(false);
    }
  };

  const end = () => {
    if (window.confirm(t("cond.endConfirm"))) finish(false);
  };

  if (checking || !ix) return <StaffShell title={t("cond.title")}>{<p className="px-1 text-muted">{t("common.loading")}</p>}</StaffShell>;

  // ---- sign in ----
  if (!token) {
    return (
      <StaffShell title={t("cond.title")}>
        {msg && <p className="panel rounded-2xl p-3 text-sm font-semibold text-demo">{msg}</p>}
        <CodeSignIn
          intro={t("cond.intro")}
          onSignedIn={(tok, who) => {
            if (who.role === "agent") {
              setMsg(t("drv.isAgent"));
              router.replace("/agent");
              return;
            }
            setToken(tok);
            loadMe(tok).catch(() => {});
          }}
        />
      </StaffShell>
    );
  }

  // ---- on a trip: big, calm, nothing to press while driving ----
  if (trip && activeG) {
    const k = along != null ? nextStopIndex(activeG, along) : null;
    const next = k != null ? ix.net.stops[activeG.pattern.stops[k]] : null;
    const age = lastSent ? now - lastSent : null;
    const healthy = age != null && age < 20000 && !offRoute;
    const lastK = trip.endK != null ? trip.endK : activeG.pattern.stops.length - 1;
    const finalName = ix.net.stops[activeG.pattern.stops[lastK]].name;
    const endDist = activeG.pattern.dists[lastK] || activeG.pattern.length;
    const pct = along != null ? Math.min(100, Math.round((along / endDist) * 100)) : 0;
    return (
      <StaffShell title={t("cond.title")} name={me?.name}>
        {replay && <p className="rounded-xl bg-demo-soft p-2 text-center text-sm font-bold text-demo">{t("cond.testMode")}</p>}
        <section className={`panel relative overflow-hidden rounded-[20px] p-6 text-center ${healthy ? "ring-2 ring-live/60" : ""}`}>
          <div className="relative flex items-center justify-center gap-2">
            <RouteChip route={activeG.route} size="lg" />
            <span className="text-2xl font-semibold tracking-tight">→ {finalName}</span>
          </div>
          {trip.plate && <p className="relative mt-1 text-sm font-semibold text-muted">{trip.plate}</p>}
          <p className={`relative mt-6 flex items-center justify-center gap-3 text-2xl font-semibold ${healthy ? "text-live" : "text-muted"}`}>
            {healthy && <span className="live-dot scale-150" />}
            {fix ? t("cond.sharing") : t("cond.waitingGps")}
          </p>
          {age != null && <p className="relative mt-1 text-sm text-muted">{t("cond.lastSent", { t: fmtAge(t, age) })}</p>}
          <div className="relative mt-6 h-2.5 rounded-full bg-card">
            <div className="h-2.5 rounded-full transition-[width] duration-700" style={{ width: `${pct}%`, background: activeG.route.color }} />
          </div>
          <div className="relative mt-2 flex justify-between text-xs text-muted">
            <span className="truncate">{activeG.pattern.from}</span>
            <span className="truncate">{finalName}</span>
          </div>
          {next && !offRoute && (
            <p className="relative mt-5 text-base">
              {t("cond.nextStop")}: <strong>{next.name}</strong>
            </p>
          )}
        </section>
        <section className="panel flex flex-col gap-2 rounded-2xl p-4">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-muted">{t("drv.finalStop")}</span>
              <span className="block truncate font-semibold">{t("drv.headingTo", { place: finalName })}</span>
            </span>
            <button type="button" onClick={() => setChangingEnd((c) => !c)} className="h-10 rounded-xl bg-card px-3 text-sm font-semibold">
              {t("drv.changeFinal")}
            </button>
          </div>
          {changingEnd && (
            <select
              value={trip.endK ?? ""}
              onChange={(e) => setFinalStop(e.target.value === "" ? null : Number(e.target.value))}
              aria-label={t("drv.finalStop")}
              className={`${field} px-3`}
            >
              <option value="">{t("drv.wholeRoute", { place: activeG.pattern.to })}</option>
              {activeG.pattern.stops.slice(0, -1).map((si, sk) =>
                sk >= Math.max(1, k ?? 1) ? (
                  <option key={sk} value={sk}>
                    {t("drv.stopsAt", { place: ix.net.stops[si].name })}
                  </option>
                ) : null,
              )}
            </select>
          )}
        </section>
        {offRoute && <p className="panel rounded-2xl p-3 text-sm font-semibold text-demo">{t("cond.offRoute", { ref: activeG.pattern.ref })}</p>}
        {gpsDenied && <LocationHelp onRetry={retryGps} />}
        {typeof navigator !== "undefined" && !navigator.onLine && <p className="panel rounded-2xl p-3 text-sm">{t("cond.offlineNote")}</p>}
        <div className="panel rounded-2xl p-4 text-center">
          <p className="font-semibold">{wakeOk ? t("cond.keepOpen") : t("cond.keepOpenNoWake")}</p>
          <p className="mt-1 text-sm text-muted">{t("drv.autoEnd")}</p>
        </div>
        <button type="button" onClick={end} className="mt-auto h-14 rounded-2xl border-2 border-danger/70 text-lg font-bold text-danger">
          {t("cond.end")}
        </button>
      </StaffShell>
    );
  }

  // ---- at the bus park: choose and start ----
  const chosenG = patternId ? ix.patterns.get(patternId) : undefined;
  const endedG = ended ? ix.patterns.get(ended.pattern) : undefined;
  const returnG = endedG ? ix.routes.get(endedG.pattern.ref)?.patterns.map((id) => ix.patterns.get(id)!).find((g) => g.pattern.id !== endedG.pattern.id) : undefined;
  return (
    <StaffShell title={t("cond.title")} name={me?.name}>
      {ended && (
        <section className="panel rounded-[20px] p-5 text-center">
          <p className="text-lg font-semibold text-live">{ended.arrived && endedG ? t("drv.arrived", { place: endedG.pattern.to }) : t("cond.tripEnded")}</p>
          {returnG && (
            <button
              type="button"
              disabled={busy}
              onClick={() => start(returnG.pattern.id, plate)}
              className="mt-4 h-16 w-full rounded-2xl bg-live px-4 text-lg font-bold text-white disabled:opacity-50"
            >
              {t("drv.returnTrip", { from: returnG.pattern.from, to: returnG.pattern.to })}
            </button>
          )}
        </section>
      )}
      {msg && <p className="panel rounded-2xl p-3 text-sm font-semibold text-demo">{msg}</p>}

      <p className="panel rounded-2xl p-4 text-sm font-semibold">⚠ {t("drv.safety")}</p>

      <div className="panel flex flex-col gap-4 rounded-[20px] p-5">
        <label className="flex flex-col gap-2">
          <span className="font-semibold">{t("cond.route")}</span>
          <select
            value={routeRef}
            onChange={(e) => {
              setRouteRef(e.target.value);
              setPatternId("");
            }}
            className={`${field} px-3`}
          >
            <option value="">—</option>
            {ix.net.routes.map((r) => (
              <option key={r.ref} value={r.ref}>
                {r.ref} · {r.name}
              </option>
            ))}
          </select>
        </label>
        {patterns.length > 0 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 font-semibold">{t("cond.direction")}</legend>
            {patterns.map((g) => (
              <button
                key={g.pattern.id}
                type="button"
                onClick={() => {
                  setPatternId(g.pattern.id);
                  setEndK(null);
                }}
                aria-pressed={patternId === g.pattern.id}
                className={`h-14 rounded-2xl border-2 px-4 text-left font-semibold ${patternId === g.pattern.id ? "border-brand bg-brand-soft text-brand" : "border-card-line bg-card"}`}
              >
                {g.pattern.from} → {g.pattern.to}
              </button>
            ))}
          </fieldset>
        )}
        {chosenG && (
          <label className="flex flex-col gap-2">
            <span className="font-semibold">{t("drv.finalStop")}</span>
            <select value={endK ?? ""} onChange={(e) => setEndK(e.target.value === "" ? null : Number(e.target.value))} className={`${field} px-3`}>
              <option value="">{t("drv.wholeRoute", { place: chosenG.pattern.to })}</option>
              {chosenG.pattern.stops.slice(1, -1).map((si, i) => (
                <option key={i + 1} value={i + 1}>
                  {t("drv.stopsAt", { place: ix.net.stops[si].name })}
                </option>
              ))}
            </select>
            <span className="text-sm text-muted">{t("drv.finalNote")}</span>
          </label>
        )}
        <label className="flex flex-col gap-2">
          <span className="font-semibold">{t("cond.plate")}</span>
          <input
            value={plate}
            onChange={(e) => setPlate(e.target.value.toUpperCase())}
            placeholder={t("cond.platePh")}
            autoCapitalize="characters"
            maxLength={20}
            className={field}
          />
        </label>
        {!!me?.plates?.length && (
          <div className="flex flex-wrap gap-2">
            <span className="w-full text-xs font-semibold text-muted">{t("drv.yourBuses")}</span>
            {me.plates.map((p) => (
              <button key={p} type="button" onClick={() => setPlate(p)} className={`h-9 rounded-full px-3 text-sm font-semibold ${plate === p ? "bg-brand text-brand-ink" : "bg-card"}`}>
                {p}
              </button>
            ))}
          </div>
        )}
        {gpsDenied && <LocationHelp onRetry={retryGps} />}
        <button type="button" disabled={busy || !patternId} onClick={() => start()} className="h-16 rounded-2xl bg-live text-xl font-bold text-white shadow-panel disabled:opacity-50">
          {t("cond.start")}
        </button>
      </div>

      {me?.today && (
        <section className="panel grid grid-cols-2 gap-3 rounded-[20px] p-5">
          <h2 className="col-span-2 text-sm font-semibold text-muted">{t("drv.today")}</h2>
          <div>
            <div className="text-4xl font-semibold tracking-[-0.03em] tabular">{me.today.trips}</div>
            <div className="text-sm text-muted">{t("drv.trips")}</div>
          </div>
          <div>
            <div className="text-4xl font-semibold tracking-[-0.03em] tabular">{me.today.minutes}</div>
            <div className="text-sm text-muted">min {t("drv.shared")}</div>
          </div>
        </section>
      )}
      {!!me?.recent?.length && (
        <section className="panel rounded-[20px] p-5">
          <h2 className="mb-2 text-sm font-semibold text-muted">{t("drv.recent")}</h2>
          <ul className="divide-y divide-line">
            {me.recent.slice(0, 5).map((r, i) => {
              const g = ix.patterns.get(r.pattern);
              return (
                <li key={i} className="flex items-center gap-2 py-2 text-sm">
                  {g && <RouteChip route={g.route} size="sm" />}
                  <span className="min-w-0 flex-1 truncate">→ {g?.pattern.to ?? r.pattern}</span>
                  <span className="text-muted tabular">{fmtClock(new Date(r.started).getTime())}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="mt-auto flex flex-col gap-3 pt-4">
        <LanguagePicker />
        <button type="button" onClick={signOut} className="text-sm text-muted underline">
          {t("cond.signOut")}
        </button>
      </div>
    </StaffShell>
  );
}
