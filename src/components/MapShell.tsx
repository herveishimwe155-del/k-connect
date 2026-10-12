"use client";
// The map app's frame: the live 3D map fills the screen; glass panels float over it.
// Computers: icon rail (left), greeting + search (top), forecast headline (home), page panel (right).
// Phones: search bar (top) and a bottom sheet.
// Every panel can be tucked away so the whole map shows; opening a stop, bus or page brings them back.
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useApp, useT } from "@/lib/store.ts";
import { IconCollapse } from "./icons.tsx";
import LayersPanel from "./LayersPanel.tsx";
import type { Insets } from "./map/controller.ts";
import SearchOverlay, { type Picked } from "./SearchOverlay.tsx";
import Sheet, { PANEL_W, useIsWide } from "./Sheet.tsx";
import { HomeHero, RAIL_W, Rail, TopBar, useIsCinema } from "./shell/Chrome.tsx";

const BusMap = dynamic(() => import("./map/BusMap.tsx"), { ssr: false });

export default function MapShell({ children }: { children: ReactNode }) {
  const wide = useIsWide();
  const cinema = useIsCinema();
  const path = usePathname();
  const set = useApp((s) => s.set);
  const searchOpen = useApp((s) => s.searchOpen);
  const pickFor = useApp((s) => s.pickFor);
  const layersOpen = useApp((s) => s.layersOpen);
  const hidden = useApp((s) => s.chromeHidden);
  const router = useRouter();
  const t = useT();

  // opening a bus, stop or page (a tap on the map, a search result) brings the panels back
  useEffect(() => {
    if (path !== "/map") useApp.getState().set({ chromeHidden: false });
  }, [path]);
  // Escape brings them back too
  useEffect(() => {
    if (!hidden) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && set({ chromeHidden: false });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hidden, set]);

  const onPick = (p: Picked | "me") => {
    if (!wide && p !== "me" && (pickFor ?? "to") === "to" && window.location.pathname !== "/plan") {
      set({ pickFor: null });
      router.push(`/go?to=${p.lat.toFixed(5)},${p.lon.toFixed(5)}&toName=${encodeURIComponent(p.name)}`);
      return;
    }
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

  // the sheet reports what it covers; the rail and top bar are fixed
  const [sheet, setSheet] = useState({ bottom: 0, right: 0 });
  const onSheet = useCallback((i: { bottom: number; right: number }) => {
    setSheet((p) => (p.bottom === i.bottom && p.right === i.right ? p : i));
  }, []);
  const left = wide ? RAIL_W : 0;
  const insets: Insets = hidden ? { top: 16, left: 0, right: 0, bottom: 0 } : { top: wide ? 104 : 112, left, right: sheet.right, bottom: sheet.bottom };

  return (
    <main className="fixed inset-0 overflow-hidden bg-bg">
      <BusMap insets={insets} />
      {/* a soft shade at the top keeps the bar readable over bright satellite photos */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 z-[5] h-36 transition-opacity duration-500 ${hidden ? "opacity-0" : ""}`}
        style={{ background: "var(--scrim)" }}
      />

      {wide && <Rail hidden={hidden} />}
      <TopBar wide={wide} left={left} right={wide ? PANEL_W - 12 : 0} hidden={hidden} />
      {cinema && path === "/map" && <HomeHero left={left} right={PANEL_W} hidden={hidden} />}

      <Sheet onInsets={onSheet} hidden={hidden}>
        {children}
      </Sheet>

      {hidden && (
        <button
          type="button"
          onClick={() => set({ chromeHidden: false })}
          className="glass rise absolute top-[max(env(safe-area-inset-top),12px)] left-3 z-30 flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold"
        >
          <IconCollapse size={18} className="text-brand" />
          {t("map.showPanels")}
        </button>
      )}

      {searchOpen && <SearchOverlay onClose={() => set({ searchOpen: false, pickFor: null })} onPick={pickFor ? onPick : undefined} />}
      {layersOpen && <LayersPanel onClose={() => set({ layersOpen: false })} />}
    </main>
  );
}
