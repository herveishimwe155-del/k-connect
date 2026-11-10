"use client";
// The frame around the map: icon rail (computers), top bar with search, and the home card with
// today's service. These are the only translucent surfaces: they float over the live map.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { Locale } from "@/i18n/index.ts";
import { useFleet } from "@/lib/fleet.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { lastPlan } from "@/lib/last-plan.ts";
import { serviceForecast, typicalWait } from "@/lib/service-forecast.ts";
import { useApp, useT } from "@/lib/store.ts";
import { bandAt, kigaliDay, kigaliSeconds } from "@/core/service.ts";
import BrandMark from "../BrandMark.tsx";
import ForecastStrip from "../charts/ForecastStrip.tsx";
import { IconBack, IconInfo, IconLayers, IconMap, IconPlace, IconRoute, IconSearch, IconSettings } from "../icons.tsx";
import RideBanner from "../RideBanner.tsx";
import ThemeToggle from "../ThemeToggle.tsx";

/** Width of the icon rail plus its margin (computers). */
export const RAIL_W = 88;

const LOCALE_TAG: Record<Locale, string> = {
  en: "en-GB",
  rw: "rw-RW",
  fr: "fr-FR",
  sw: "sw-KE",
};

export function Rail({ hidden = false }: { hidden?: boolean }) {
  const t = useT();
  const path = usePathname();
  const set = useApp((s) => s.set);
  const items = [
    {
      href: "/map",
      icon: <IconMap />,
      label: t("rail.map"),
      active: path === "/map" || /^\/(stop|park|bus)\//.test(path),
    },
    {
      href: "/routes",
      icon: <IconRoute />,
      label: t("rail.routes"),
      active: path === "/routes" || path.startsWith("/route/"),
    },
    {
      href: "/plan",
      icon: <IconPlace />,
      label: t("rail.plan"),
      active: path === "/plan",
    },
  ];
  const cls = (on: boolean) =>
    `group relative flex h-11 w-11 items-center justify-center rounded-[14px] ${on ? "bg-brand text-brand-ink" : "text-muted hover:bg-card-hover hover:text-text"}`;
  const tip =
    "pointer-events-none absolute left-full ml-3 rounded-lg bg-text px-2 py-1 text-xs font-semibold whitespace-nowrap text-bg opacity-0 transition-opacity delay-300 group-hover:opacity-100 group-focus-visible:opacity-100";
  return (
    <nav
      className={`glass absolute top-3 bottom-3 left-3 z-40 flex w-16 flex-col items-center rounded-[22px] py-3 transition-[translate,opacity] duration-500 ease-[var(--ease-out)] ${hidden ? "-translate-x-[calc(100%+24px)] opacity-0" : ""}`}
      aria-label="K-connect"
      inert={hidden}
    >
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
      <Link href="/settings" aria-label={t("settings.title")} aria-current={path === "/settings" ? "page" : undefined} className={`${cls(path === "/settings")} mt-auto mb-2`}>
        <IconSettings />
        <span className={tip}>{t("settings.title")}</span>
      </Link>
      <Link href="/" aria-label={t("rail.about")} className={cls(false)}>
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
    date = new Intl.DateTimeFormat(LOCALE_TAG[locale], {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Africa/Kigali",
    }).format(now);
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

function StatusChip() {
  const t = useT();
  const router = useRouter();
  const { fleet } = useFleet(2000);
  const [turn, setTurn] = useState(0);
  const live = fleet.live;
  // tapping the live count shows the live buses one after the other
  const next = () => {
    if (!live.length) return;
    const v = live[turn % live.length];
    setTurn(turn + 1);
    router.push(`/bus/${encodeURIComponent(v.id)}`);
  };
  return (
    <div className="glass flex h-8 shrink-0 items-center gap-2 rounded-full px-3 text-xs font-bold">
      <button
        type="button"
        onClick={next}
        disabled={!live.length}
        aria-label={live.length ? t("status.showLive") : undefined}
        className={`flex items-center gap-1.5 text-live ${live.length ? "-ml-1.5 rounded-full bg-live-soft px-1.5 py-0.5" : ""}`}
      >
        <span className="live-dot" />
        <span className="tabular">{t("status.liveCount", { n: live.length })}</span>
      </button>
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

function Notice({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setOpen((o) => !o)}
      aria-expanded={open}
      aria-live="polite"
      className={`glass min-w-0 flex-1 px-3.5 text-left text-xs leading-5 font-medium text-muted active:scale-100 ${open ? "rounded-2xl py-1.5" : "h-8 truncate rounded-full py-1.5"}`}
    >
      {text}
    </button>
  );
}

/** On phones: the way back from the live map to the trip planner (to the plan the rider was on, if any). */
function BackToPlan() {
  const t = useT();
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => router.push(lastPlan())}
      aria-label={t("map.backToPlan")}
      className="glass flex h-11 shrink-0 items-center gap-0.5 rounded-[14px] pr-3 pl-1.5 text-[15px] font-semibold text-brand"
    >
      <IconBack size={22} />
      {t("tab.plan")}
    </button>
  );
}

export function TopBar({ wide, left, right, hidden = false }: { wide: boolean; left: number; right: number; hidden?: boolean }) {
  const t = useT();
  const set = useApp((s) => s.set);
  const online = useApp((s) => s.online);
  const locale = useApp((s) => s.locale) ?? "en";
  const announcements = useApp((s) => s.announcements);
  const showStatus = useApp((s) => s.showStatus);
  const tickerText = !online ? t("common.offline") : announcements.length ? announcements.map((a) => a[locale] || a.en).join("   •   ") : t("ticker.preview");

  return (
    <div
      className={`pointer-events-none absolute top-0 z-30 flex flex-col gap-2 p-3 transition-[translate,opacity] duration-500 ease-[var(--ease-out)] ${hidden ? "-translate-y-[calc(100%+24px)] opacity-0" : ""}`}
      style={{ left, right }}
      inert={hidden}
    >
      <div className="pointer-events-auto flex items-center gap-2.5">
        {!wide && <BackToPlan />}
        <button
          type="button"
          onClick={() => set({ searchOpen: true })}
          className={`glass flex h-11 min-w-0 items-center gap-2 rounded-[14px] px-3.5 text-left text-[15px] text-muted hover:bg-card-hover ${wide ? "ml-auto w-full max-w-md" : "flex-1"}`}
        >
          <IconSearch size={18} className="shrink-0" />
          <span className="truncate">{t("search.placeholder")}</span>
        </button>
        {wide ? (
          <ThemeToggle className="glass rounded-[14px]! text-text" />
        ) : (
          <>
            <button
              type="button"
              onClick={() => set({ layersOpen: true })}
              aria-label={t("map.layers")}
              className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-text"
            >
              <IconLayers />
            </button>
            <Link href="/settings" aria-label={t("settings.title")} className="glass flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-text">
              <IconSettings />
            </Link>
          </>
        )}
      </div>
      {showStatus && (
        <div className="pointer-events-auto flex items-start gap-2">
          <StatusChip />
          <Notice text={tickerText} />
        </div>
      )}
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
  return {
    points,
    band,
    wait,
    nowHour: Math.floor(kigaliSeconds(now) / 3600),
    live: fleet.live.length,
    demo: fleet.demo.length,
  };
}

export function HomeHero({ left, right, hidden = false }: { left: number; right: number; hidden?: boolean }) {
  const t = useT();
  const f = useServiceForecast();
  const show = useApp((s) => s.showForecast);
  if (!useHydrated() || !f.points.length || !show) return null;
  return (
    <>
      <section
        className={`glass rise absolute bottom-5 z-20 rounded-[22px] px-3 pt-3 pb-1 transition-[translate,opacity] duration-500 ease-[var(--ease-out)] ${hidden ? "translate-y-[calc(100%+32px)] opacity-0" : ""}`}
        style={{ left: left + 8, right: right + 72 }}
        inert={hidden}
      >
        <div className="flex items-baseline justify-between px-2">
          <h2 className="text-sm font-semibold">{t("forecast.title")}</h2>
          <span className="text-xs text-faint">{t("forecast.note")}</span>
        </div>
        <ForecastStrip points={f.points} nowHour={f.nowHour} className="mt-1 text-text" />
      </section>
    </>
  );
}
