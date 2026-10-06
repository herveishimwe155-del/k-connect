"use client";
import "maplibre-gl/dist/maplibre-gl.css";
import { version as MAPLIBRE_VERSION } from "maplibre-gl/package.json";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useApp } from "@/lib/store.ts";
import { useDark } from "@/lib/theme.ts";
import { createMapController, type MapController, type MapLibre } from "./controller.ts";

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

export default function BusMap({ insets }: { insets: { bottom: number; left: number } }) {
  const el = useRef<HTMLDivElement>(null);
  const ctl = useRef<MapController | null>(null);
  const router = useRouter();
  const dark = useDark();
  const darkRef = useRef(dark);
  const insetsRef = useRef(insets);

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

  // MapLibre's CSS sets position:relative on its container, so size it from a wrapper
  return (
    <div className="absolute inset-0">
      <div ref={el} className="h-full w-full" role="application" aria-label="Map of Kigali buses" />
    </div>
  );
}
