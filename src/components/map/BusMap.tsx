"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { version as MAPLIBRE_VERSION } from "maplibre-gl/package.json";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { locateUser, useApp, useT } from "@/lib/store.ts";
import { IconCollapse, IconExpand, IconLocate } from "../icons.tsx";
import { useDark } from "@/lib/theme.ts";
import { createMapController, type Insets, type MapController, type MapLibre } from "./controller.ts";

// MapLibre 6 ships as ES modules: a main file and a worker that share one chunk. Loading them
// from the same folder (copied to /public by scripts/copy-maplibre.ts) means phones download
// the shared code once instead of once per bundle.
const BASE = `/maplibre/${MAPLIBRE_VERSION}`;
let runtime: Promise<MapLibre> | null = null;
function loadMapLibre(): Promise<MapLibre> {
  runtime ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${BASE}/maplibre-gl.mjs`).then((ml: MapLibre) => {
    ml.setWorkerUrl(`${BASE}/maplibre-gl-worker.mjs`);
    return ml;
  });
  return runtime;
}

const mapButton = "flex h-11 w-11 items-center justify-center rounded-2xl transition";
const idle = "glass text-text hover:bg-card-hover";
const active = "border border-brand bg-brand text-brand-ink";

export default function BusMap({ insets }: { insets: Insets }) {
  const t = useT();
  const el = useRef<HTMLDivElement>(null);
  const ctl = useRef<MapController | null>(null);
  const router = useRouter();
  const dark = useDark();
  const darkRef = useRef(dark);
  const insetsRef = useRef(insets);
  const view3d = useApp((s) => s.view3d);
  const hidden = useApp((s) => s.chromeHidden);
  const set = useApp((s) => s.set);
  const [bearing, setBearing] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let c: MapController | null = null;
    loadMapLibre().then((ml) => {
      if (cancelled || !el.current) return;
      c = createMapController(
        ml,
        el.current,
        (href) => {
          useApp.getState().set({ follow: null });
          router.push(href);
        },
        darkRef.current,
        (cam) => setBearing(cam.bearing),
      );
      c.setInsets(insetsRef.current);
      ctl.current = c;
    });
    return () => {
      cancelled = true;
      c?.destroy();
      ctl.current = null;
    };
  }, [router]);

  useEffect(() => {
    darkRef.current = dark;
    ctl.current?.setDark(dark);
  }, [dark]);

  useEffect(() => {
    insetsRef.current = insets;
    ctl.current?.setInsets(insets);
  }, [insets]);

  // locate, 3D, compass and "hide panels" stack in the bottom-right corner of the open map (clear of every panel)
  return (
    <div className="absolute inset-0">
      <div ref={el} className="h-full w-full" role="application" aria-label="Map of Kigali buses" />
      <div
        className="absolute z-10 flex flex-col-reverse gap-2 transition-[bottom,right] duration-200"
        style={{ right: insets.right + 12, bottom: insets.bottom + (insets.bottom > 0 ? 12 : 20) }}
      >
        <button
          type="button"
          aria-label={t("map.locate")}
          onClick={async () => {
            const pos = await locateUser();
            if (pos) set({ focus: { kind: "near", at: pos } });
          }}
          className={`${mapButton} ${idle} text-brand`}
        >
          <IconLocate />
        </button>
        <button
          type="button"
          onClick={() => set({ view3d: !view3d, lookChosen: true })}
          aria-pressed={view3d}
          aria-label={t("map.toggle3d")}
          className={`${mapButton} ${view3d ? active : idle} text-sm font-extrabold`}
        >
          3D
        </button>
        <button
          type="button"
          onClick={() => set({ chromeHidden: !hidden })}
          aria-pressed={hidden}
          aria-label={t(hidden ? "map.showPanels" : "map.hidePanels")}
          title={t(hidden ? "map.showPanels" : "map.hidePanels")}
          className={`${mapButton} ${idle}`}
        >
          {hidden ? <IconCollapse /> : <IconExpand />}
        </button>
        {view3d && Math.abs(bearing) > 0.5 && (
          <button type="button" onClick={() => ctl.current?.resetNorth()} aria-label={t("map.north")} className={`${mapButton} ${idle}`}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden style={{ transform: `rotate(${-bearing}deg)` }}>
              <path d="M12 2 16 12H8Z" fill="#ff5a5a" />
              <path d="M12 22 8 12h8Z" fill="currentColor" opacity="0.45" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
