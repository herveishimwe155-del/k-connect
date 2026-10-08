"use client";
// The map app's frame: the live 3D map fills the screen; glass panels float over it.
// Computers: icon rail (left), greeting + search (top), forecast headline (home), page panel (right).
// Phones: search bar (top) and a bottom sheet.
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";
import { useApp } from "@/lib/store.ts";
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

  // the sheet reports what it covers; the rail and top bar are fixed
  const [sheet, setSheet] = useState({ bottom: 0, right: 0 });
  const onSheet = useCallback((i: { bottom: number; right: number }) => {
    setSheet((p) => (p.bottom === i.bottom && p.right === i.right ? p : i));
  }, []);
  const left = wide ? RAIL_W : 0;
  const insets: Insets = { top: wide ? 104 : 112, left, right: sheet.right, bottom: sheet.bottom };

  return (
    <main className="fixed inset-0 overflow-hidden bg-bg">
      <BusMap insets={insets} />
      {/* a soft shade at the top keeps the bar readable over bright satellite photos */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-36" style={{ background: "var(--scrim)" }} />

      {wide && <Rail />}
      <TopBar wide={wide} left={left} right={wide ? PANEL_W - 12 : 0} />
      {cinema && path === "/map" && <HomeHero left={left} right={PANEL_W} />}

      <Sheet onInsets={onSheet}>{children}</Sheet>

      {searchOpen && <SearchOverlay onClose={() => set({ searchOpen: false, pickFor: null })} onPick={pickFor ? onPick : undefined} />}
      {layersOpen && <LayersPanel onClose={() => set({ layersOpen: false })} />}
    </main>
  );
}
