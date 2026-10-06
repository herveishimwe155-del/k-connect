"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useState, type ReactNode } from "react";
import { useFleet } from "@/lib/fleet.ts";
import { locateUser, useApp, useT } from "@/lib/store.ts";
import { IconLayers, IconLocate, IconSearch } from "./icons.tsx";
import LayersPanel from "./LayersPanel.tsx";
import RideBanner from "./RideBanner.tsx";
import SearchOverlay, { type Picked } from "./SearchOverlay.tsx";
import Sheet, { useIsWide } from "./Sheet.tsx";

const BusMap = dynamic(() => import("./map/BusMap.tsx"), { ssr: false });

function Logo() {
  return (
    <Link href="/" aria-label="K-connect home" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-brand-ink shadow-sheet">
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
        <path d="M8 6v20M8 16l9-10M8 16l9 10" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="24" cy="16" r="3.6" fill="var(--sun)" />
      </svg>
    </Link>
  );
}

function StatusChip() {
  const t = useT();
  const { fleet } = useFleet(2000);
  return (
    <div className="flex h-8 shrink-0 items-center gap-2 rounded-full border border-line bg-surface/95 px-3 text-xs font-bold shadow-sheet backdrop-blur">
      <span className="flex items-center gap-1.5 text-live">
        <span className="live-dot" />
        <span className="tabular">{t("status.liveCount", { n: fleet.live.length })}</span>
      </span>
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
    <div className="relative h-8 min-w-0 flex-1 overflow-hidden rounded-full border border-line bg-surface/95 shadow-sheet backdrop-blur" aria-live="polite">
      <div className="ticker-track flex w-max whitespace-nowrap text-xs leading-8 font-medium text-muted">
        <span className="px-4">{text}</span>
        <span className="px-4" aria-hidden>
          {text}
        </span>
      </div>
    </div>
  );
}

export default function MapShell({ children }: { children: ReactNode }) {
  const t = useT();
  const wide = useIsWide();
  const set = useApp((s) => s.set);
  const searchOpen = useApp((s) => s.searchOpen);
  const pickFor = useApp((s) => s.pickFor);
  const router = useRouter();
  const onPick = (p: Picked | "me") => {
    const q = new URLSearchParams(window.location.pathname === "/plan" ? window.location.search : "");
    const key = pickFor ?? "to";
    if (p === "me") {
      q.set(key, "me");
      q.delete(`${key}Name`);
    } else {
      q.set(key, `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`);
      q.set(`${key}Name`, p.name);
    }
    set({ pickFor: null });
    router.replace(`/plan?${q.toString()}`);
  };
  const layersOpen = useApp((s) => s.layersOpen);
  const online = useApp((s) => s.online);
  const locale = useApp((s) => s.locale) ?? "en";
  const announcements = useApp((s) => s.announcements);
  const tickerText = !online
    ? t("common.offline")
    : announcements.length
      ? announcements.map((a) => a[locale] || a.en).join("   •   ")
      : t("ticker.preview");
  const [insets, setInsets] = useState({ bottom: 0, left: 0 });
  const onInsets = useCallback((i: { bottom: number; left: number }) => {
    setInsets((p) => (p.bottom === i.bottom && p.left === i.left ? p : i));
  }, []);

  return (
    <main className="fixed inset-0 overflow-hidden bg-bg">
      <BusMap insets={insets} />

      {/* top bar */}
      <div className={`pointer-events-none absolute top-0 z-30 flex flex-col gap-2 p-3 ${wide ? "left-0 w-[424px]" : "inset-x-0"}`}>
        <div className="pointer-events-auto flex items-center gap-2">
          <Logo />
          <button
            type="button"
            onClick={() => set({ searchOpen: true })}
            className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 text-left text-[15px] text-faint shadow-sheet"
          >
            <IconSearch size={18} className="shrink-0 text-muted" />
            <span className="truncate">{t("search.placeholder")}</span>
          </button>
          <button
            type="button"
            onClick={() => set({ layersOpen: true })}
            aria-label={t("map.layers")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-surface text-text shadow-sheet"
          >
            <IconLayers />
          </button>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <StatusChip />
          <Ticker text={tickerText} />
        </div>
        <RideBanner />
      </div>

      {/* locate button, kept above the sheet on phones */}
      <button
        type="button"
        aria-label={t("map.locate")}
        onClick={async () => {
          const pos = await locateUser();
          if (pos) set({ focus: { kind: "near", at: pos } });
        }}
        className="absolute right-3 z-10 flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface text-brand shadow-sheet transition-[bottom] duration-200"
        style={{ bottom: wide ? 24 : insets.bottom + 12 }}
      >
        <IconLocate />
      </button>

      <Sheet onInsets={onInsets}>{children}</Sheet>

      {searchOpen && <SearchOverlay onClose={() => set({ searchOpen: false, pickFor: null })} onPick={pickFor ? onPick : undefined} />}
      {layersOpen && <LayersPanel onClose={() => set({ layersOpen: false })} />}
    </main>
  );
}
