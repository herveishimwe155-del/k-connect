"use client";
// The frame around the map: icon rail (computers), top bar with greeting and search, and the home
// "forecast" headline. Everything is frosted glass floating over the live 3D map.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@/i18n/index.ts";
import { useFleet } from "@/lib/fleet.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { serviceForecast, typicalWait } from "@/lib/service-forecast.ts";
import { useApp, useT } from "@/lib/store.ts";
import { bandAt, kigaliDay, kigaliSeconds } from "@/core/service.ts";
import BrandMark from "../BrandMark.tsx";
import ForecastStrip from "../charts/ForecastStrip.tsx";
import { IconInfo, IconLayers, IconMap, IconPlace, IconRoute, IconSearch } from "../icons.tsx";
import RideBanner from "../RideBanner.tsx";
import ThemeToggle from "../ThemeToggle.tsx";

/** Width of the icon rail plus its margin (computers). */
export const RAIL_W = 88;

const LOCALE_TAG: Record<Locale, string> = { en: "en-GB", rw: "rw-RW", fr: "fr-FR", sw: "sw-KE" };

export function Rail() {
  const t = useT();
  const path = usePathname();
  const set = useApp((s) => s.set);
  const items = [
    { href: "/map", icon: <IconMap />, label: t("rail.map"), active: path === "/map" || /^\/(stop|park|bus)\//.test(path) },
    { href: "/routes", icon: <IconRoute />, label: t("rail.routes"), active: path === "/routes" || path.startsWith("/route/") },
    { href: "/plan", icon: <IconPlace />, label: t("rail.plan"), active: path === "/plan" },
  ];
  const cls = (on: boolean) =>
    `group relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${on ? "bg-brand text-brand-ink shadow-glass" : "text-muted hover:bg-card-hover hover:text-text"}`;
  const tip = "pointer-events-none absolute left-full ml-3 rounded-xl glass-strong px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-text opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100";
  return (
    <nav className="glass absolute top-3 bottom-3 left-3 z-40 flex w-16 flex-col items-center rounded-[26px] py-3" aria-label="K-connect">
      <Link href="/map" aria-label="K-connect" className="mb-4">
        <BrandMark size={42} />
      </Link>
      <div className="flex flex-col gap-2">
        {items.map((it) => (
          <Link key={it.href} href={it.href} aria-label={it.label} aria-current={it.active ? "page" : undefined} className={cls(it.active)}>
            {it.icon}
            <span className={tip}>{it.label}</span>
          </Link>
        ))}
        <button type="button" aria-label={t("rail.layers")} onClick={() => set({ layersOpen: true })} className={cls(false)}>
          <IconLayers />
          <span className={tip}>{t("rail.layers")}</span>
        </button>
      </div>
      <Link href="/" aria-label={t("rail.about")} className={`${cls(false)} mt-auto`}>
        <IconInfo />
        <span className={tip}>{t("rail.about")}</span>
      </Link>
    </nav>
  );
}

/** "Good morning" and today's date in Kigali (null until the page has loaded, so the server never guesses the time). */
export function useGreeting(): { greet: string; date: string } | null {
  const t = useT();
  const locale = useApp((s) => s.locale) ?? "en";
  const { now } = useFleet(60000);
  const hydrated = useHydrated();
  if (!hydrated) return null;
  const h = kigaliSeconds(now) / 3600;
  const greet = h < 12 ? t("greet.morning") : h < 17 ? t("greet.afternoon") : t("greet.evening");
  let date = "";
  try {
    date = new Intl.DateTimeFormat(LOCALE_TAG[locale], { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Kigali" }).format(now);
  } catch {}
  return { greet, date };
}

/** Wide enough for the headline between the rail and the panel. */
export function useIsCinema() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1180px) and (min-height: 640px)");
    const f = () => setOn(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return on;
}

function Greeting() {
  const g = useGreeting();
  if (!g) return <div className="h-10" />;
  const { greet, date } = g;
  return (
    <div className="min-w-0 leading-tight [text-shadow:0_1px_12px_var(--bg)]">
      <div className="text-xs font-medium text-muted">{greet}</div>
      <div className="truncate text-[15px] font-bold">Kigali · {date}</div>
    </div>
  );
}

function StatusChip() {
  const t = useT();
  const { fleet } = useFleet(2000);
  return (
    <div className="glass flex h-8 shrink-0 items-center gap-2 rounded-full px-3 text-xs font-bold">
      <span className="flex items-center gap-1.5 text-live">
        <span className="live-dot" />
        <span className="tabular">{t("status.liveCount", { n: fleet.live.length })}</span>
      </span>
      {fleet.estimated.length > 0 && (
        <>
          <span className="text-faint">·</span>
          <span className="tabular text-brand">{t("status.estimatedCount", { n: fleet.estimated.length })}</span>
        </>
      )}
      {fleet.demo.length > 0 && (
        <>
          <span className="text-faint">·</span>
          <span className="tabular text-demo">{t("status.demoCount", { n: fleet.demo.length })}</span>
        </>
      )}
    </div>
  );
}

function Ticker({ text }: { text: string }) {
  return (
    <div className="glass relative h-8 min-w-0 flex-1 overflow-hidden rounded-full" aria-live="polite">
      <div className="ticker-track flex w-max whitespace-nowrap text-xs leading-8 font-medium text-muted">
        <span className="px-4">{text}</span>
        <span className="px-4" aria-hidden>
          {text}
        </span>
      </div>
    </div>
  );
}

export function TopBar({ wide, left, right }: { wide: boolean; left: number; right: number }) {
  const t = useT();
  const set = useApp((s) => s.set);
  const online = useApp((s) => s.online);
  const locale = useApp((s) => s.locale) ?? "en";
  const announcements = useApp((s) => s.announcements);
  const tickerText = !online
    ? t("common.offline")
    : announcements.length
      ? announcements.map((a) => a[locale] || a.en).join("   •   ")
      : t("ticker.preview");

  return (
    <div className="pointer-events-none absolute top-0 z-30 flex flex-col gap-2 p-3" style={{ left, right }}>
      <div className="pointer-events-auto flex items-center gap-2.5">
        {wide ? (
          <Greeting />
        ) : (
          <Link href="/map" aria-label="K-connect home" className="shrink-0 rounded-2xl shadow-glass">
            <BrandMark />
          </Link>
        )}
        <button
          type="button"
          onClick={() => set({ searchOpen: true })}
          className={`glass flex h-11 min-w-0 items-center gap-2 rounded-2xl px-3.5 text-left text-[15px] text-muted transition hover:bg-card-hover ${wide ? "ml-auto w-full max-w-md" : "flex-1"}`}
        >
          <IconSearch size={18} className="shrink-0" />
          <span className="truncate">{t("search.placeholder")}</span>
        </button>
        <ThemeToggle className="glass text-text" />
        {!wide && (
          <button
            type="button"
            onClick={() => set({ layersOpen: true })}
            aria-label={t("map.layers")}
            className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-text"
          >
            <IconLayers />
          </button>
        )}
      </div>
      <div className="pointer-events-auto flex items-center gap-2">
        <StatusChip />
        <Ticker text={tickerText} />
      </div>
      <RideBanner />
    </div>
  );
}

/** Today's service as a forecast: headline for the time of day, and buses on the road hour by hour. */
export function useServiceForecast() {
  const ix = useApp((s) => s.net);
  const { fleet, now } = useFleet(30000);
  const day = kigaliDay(now);
  const points = useMemo(() => (ix ? serviceForecast(ix, now) : []), [ix, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const band = bandAt(kigaliSeconds(now));
  const wait = ix ? typicalWait(ix, band) : null;
  return { points, band, wait, nowHour: Math.floor(kigaliSeconds(now) / 3600), live: fleet.live.length, demo: fleet.demo.length };
}

export function HomeHero({ left, right }: { left: number; right: number }) {
  const t = useT();
  const f = useServiceForecast();
  if (!useHydrated() || !f.points.length) return null;
  return (
    <>
      {/* soft shade so the headline reads over any part of the map */}
      <div
        className="pointer-events-none absolute inset-y-0 z-[5] w-[58%]"
        style={{ left: 0, background: "linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 55%, transparent) 45%, transparent 100%)", opacity: 0.85 }}
      />
      <section className="rise pointer-events-none absolute z-20 max-w-[560px]" style={{ left: left + 20, top: 128 }}>
        <span className="glass pointer-events-auto inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold">
          <span className="live-dot" />
          {t("hero.pill")}
        </span>
        <h1 className="mt-5 text-6xl leading-[1.02] font-medium tracking-tight text-balance [text-shadow:0_2px_30px_var(--bg)]">{t(`hero.${f.band}.t`)}</h1>
        <p className="mt-5 max-w-md text-[15px] leading-relaxed text-pretty text-muted [text-shadow:0_1px_12px_var(--bg)]">
          {t(`hero.${f.band}.b`, { n: f.wait ?? "—" })}
        </p>
        <p className="mt-3 text-sm font-semibold [text-shadow:0_1px_12px_var(--bg)]">{t("hero.counts", { live: f.live, demo: f.demo })}</p>
      </section>
      <section className="glass rise absolute bottom-5 z-20 rounded-[26px] px-3 pt-3 pb-1" style={{ left: left + 8, right: right + 72, animationDelay: "120ms" }}>
        <div className="flex items-baseline justify-between px-2">
          <h2 className="text-sm font-bold">{t("forecast.title")}</h2>
          <span className="text-xs text-faint">{t("forecast.note")}</span>
        </div>
        <ForecastStrip points={f.points} nowHour={f.nowHour} className="mt-1 text-text" />
      </section>
    </>
  );
}
