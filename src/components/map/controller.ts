// Imperative MapLibre controller. Subscribes straight to the app store (no React re-renders
// per frame) and animates buses at ~10 fps.
import type { GeoJSONSource, LngLatBoundsLike, Map as MLMap } from "maplibre-gl";
import { extrapolate } from "@/core/eta.ts";
import { pointAt, type LngLat } from "@/core/geo.ts";
import type { NetIndex } from "@/core/network.ts";
import type { Vehicle } from "@/core/vehicles.ts";
import { computeFleet } from "@/lib/fleet.ts";
import { useApp, type Focus } from "@/lib/store.ts";
import { translator } from "@/i18n/index.ts";
import { busCard, parkCard, type ShownBus } from "./hover.ts";

const STYLES = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};
export const KIGALI_CENTER: LngLat = [30.0815, -1.9535];
/** Rwanda, for the "All Rwanda" view */
const RWANDA_BOUNDS: [[number, number], [number, number]] = [
  [28.86, -2.84],
  [30.9, -1.05],
];
/** how far the map can be moved: Rwanda with its neighbours' borders in view */
const MAX_BOUNDS: LngLatBoundsLike = [
  [27.2, -4.4],
  [32.6, 0.6],
];
// free, keyless sources (the same kind God's Eye uses): Esri World Imagery and AWS/Mapzen terrain
const SATELLITE_TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const TERRAIN_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
const TERRAIN_EXAGGERATION = 1.4; // Kigali's hills read better slightly exaggerated
const FONT = ["Noto Sans Bold"];
/** one bright colour for a planned journey, distinct from every route colour and from satellite photos */
const PLAN_COLOR = "#ff2e93";
const FRAME_MS = 100;
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

type Nav = (href: string) => void;

export interface MapController {
  destroy: () => void;
  setDark: (dark: boolean) => void;
  /** screen space covered by panels (the camera keeps things out from under them) */
  setInsets: (insets: Insets) => void;
  /** turn the map back to north-up */
  resetNorth: () => void;
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export type CameraListener = (c: { bearing: number; pitch: number }) => void;

// ---------- bus icons drawn on demand ----------
function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function addBusImage(map: MLMap, id: string) {
  // bus|ref|color|kind|dark
  const [, ref, color, kind, darkFlag] = id.split("|");
  const dark = darkFlag === "1";
  const r = 2;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = `800 ${13 * r}px Inter, system-ui, sans-serif`;
  const tw = ctx.measureText(ref).width;
  const h = 22 * r;
  const pad = 7 * r;
  const b = 2 * r;
  const w = Math.max(h, Math.ceil(tw + pad * 2));
  canvas.width = w + b * 2;
  canvas.height = h + b * 2;
  ctx.font = `800 ${13 * r}px Inter, system-ui, sans-serif`;
  roundRect(ctx, b, b, w, h, h / 2);
  if (kind === "live") {
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = b;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
  } else if (kind === "estimated") {
    // a real bus seen leaving the park: route colour, softer, with a dashed white edge
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.setLineDash([3 * r, 2 * r]);
    ctx.lineWidth = b;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
  } else {
    ctx.fillStyle = dark ? "#18222e" : "#ffffff";
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.setLineDash([4 * r, 2.5 * r]);
    ctx.lineWidth = b;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = dark ? "#e8eef5" : color;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ref, b + w / 2, b + h / 2 + r);
  map.addImage(id, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: r });
}

function addArrowImage(map: MLMap, id: string) {
  const [, color] = id.split("|");
  const r = 2;
  const canvas = document.createElement("canvas");
  canvas.width = 16 * r;
  canvas.height = 40 * r;
  const ctx = canvas.getContext("2d")!;
  // triangle at the top of a tall transparent canvas so rotation pivots on the bus centre
  ctx.beginPath();
  ctx.moveTo(8 * r, 0);
  ctx.lineTo(15 * r, 9 * r);
  ctx.lineTo(1 * r, 9 * r);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5 * r;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  map.addImage(id, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: r });
}

function addParkImage(map: MLMap, id: string) {
  // park|dark
  const dark = id.endsWith("|1");
  const r = 2;
  const s = 30 * r;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = s;
  const ctx = canvas.getContext("2d")!;
  roundRect(ctx, 2 * r, 2 * r, s - 4 * r, s - 4 * r, 8 * r);
  ctx.fillStyle = dark ? "#3aa7ec" : "#0072bb";
  ctx.fill();
  ctx.lineWidth = 2.5 * r;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  // little bus glyph
  ctx.fillStyle = "#ffffff";
  roundRect(ctx, 9 * r, 8 * r, 12 * r, 12 * r, 2.5 * r);
  ctx.fill();
  ctx.fillStyle = dark ? "#3aa7ec" : "#0072bb";
  ctx.fillRect(10.5 * r, 10 * r, 9 * r, 4 * r);
  ctx.beginPath();
  ctx.arc(11.8 * r, 17 * r, 1.2 * r, 0, Math.PI * 2);
  ctx.arc(18.2 * r, 17 * r, 1.2 * r, 0, Math.PI * 2);
  ctx.fill();
  map.addImage(id, ctx.getImageData(0, 0, s, s), { pixelRatio: r });
}

// ---------- GeoJSON builders ----------
function routeFeatures(ix: NetIndex): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: ix.patternList.map((g) => ({
      type: "Feature",
      properties: { ref: g.pattern.ref, pid: g.pattern.id, color: g.route.color },
      geometry: { type: "LineString", coordinates: g.line },
    })),
  };
}

function stopFeatures(ix: NetIndex, only?: Set<number>): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: ix.net.stops.flatMap((s, i) =>
      only && !only.has(i)
        ? []
        : [{ type: "Feature" as const, properties: { i, id: s.id, name: s.name }, geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] } }],
    ),
  };
}

function parkFeatures(ix: NetIndex): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: ix.net.parks.map((p) => ({
      type: "Feature",
      properties: { id: p.id, name: p.name },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };
}

/** Patterns to highlight for the current focus. */
function focusPatterns(ix: NetIndex, focus: Focus, fleet: Vehicle[]): string[] {
  switch (focus.kind) {
    case "route":
      return focus.patternId ? [focus.patternId] : (ix.routes.get(focus.ref)?.patterns ?? []);
    case "bus": {
      const pid = focus.patternId ?? fleet.find((v) => v.id === focus.id)?.patternId;
      return pid ? [pid] : [];
    }
    case "stop":
      return [];
    default:
      return [];
  }
}

/** The MapLibre runtime, loaded from /public at run time (see BusMap). */
export type MapLibre = typeof import("maplibre-gl");

export function createMapController(ml: MapLibre, container: HTMLElement, nav: Nav, initialDark: boolean, onCamera?: CameraListener): MapController {
  let dark = initialDark;
  let destroyed = false;
  let styleReady = false;
  let insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** camera padding: the visible map area between the panels, plus a margin */
  const pad = (m: number) => ({ top: insets.top + m, bottom: insets.bottom + m, left: insets.left + m, right: insets.right + m });
  const display = new Map<string, number>(); // smoothed along-distance of live buses
  let trail: LngLat[] = [];
  let trailFor: string | null = null;
  let lastFollowMove = 0;
  let highlightKey = "";
  let framedNetwork = false;
  /** the base map's own layers (captured before ours are added) with their original visibility */
  let basemap: { id: string; type: string; vis: "visible" | "none" }[] = [];
  const start3d = useApp.getState().view3d;
  /** buses drawn in the last frame (for hover cards) */
  let shown = new Map<string, ShownBus>();
  let planActive = false;

  const map = new ml.Map({
    container,
    style: dark ? STYLES.dark : STYLES.light,
    center: KIGALI_CENTER,
    zoom: 12.2,
    pitch: start3d ? 55 : 0,
    bearing: start3d ? -18 : 0,
    minZoom: 6.3,
    maxZoom: 18.5,
    maxPitch: 72,
    maxBounds: MAX_BOUNDS,
    attributionControl: { compact: true },
    pitchWithRotate: true,
    dragRotate: start3d,
    touchPitch: start3d,
  });
  if (!start3d) map.touchZoomRotate.disableRotation();

  if (process.env.NODE_ENV !== "production") (window as unknown as { __kmap: MLMap }).__kmap = map;
  map.on("error", (e) => console.warn("[map]", e.error?.message ?? e));

  // bus / arrow / park icons are drawn on demand the first time a layer asks for them
  map.setMissingStyleImageResolver((id) => {
    if (map.hasImage(id)) return;
    if (id.startsWith("bus|")) addBusImage(map, id);
    else if (id.startsWith("arrow|")) addArrowImage(map, id);
    else if (id.startsWith("park|")) addParkImage(map, id);
  });

  const src = (id: string) => map.getSource(id) as GeoJSONSource | undefined;

  function install() {
    basemap = map.getStyle().layers.map((l) => ({
      id: l.id,
      type: l.type,
      vis: ((l.layout as { visibility?: "visible" | "none" } | undefined)?.visibility ?? "visible") as "visible" | "none",
    }));
    // satellite photos sit just above the background, under everything else
    if (!map.getSource("satellite")) {
      map.addSource("satellite", {
        type: "raster",
        tiles: [SATELLITE_TILES],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
      });
    }
    map.addLayer(
      { id: "satellite", type: "raster", source: "satellite", layout: { visibility: "none" }, paint: { "raster-fade-duration": 150 } },
      basemap.find((l) => l.type !== "background")?.id,
    );
    if (!map.getSource("terrain")) {
      map.addSource("terrain", {
        type: "raster-dem",
        tiles: [TERRAIN_TILES],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 14,
        attribution: "Elevation © Mapzen, AWS Terrain Tiles",
      });
    }
    // insert our lines under the base map's labels so street names stay readable
    const firstSymbol = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
    const add = (id: string, data: GeoJSON.FeatureCollection = EMPTY, extra: Record<string, unknown> = {}) => {
      if (!map.getSource(id)) map.addSource(id, { type: "geojson", data, ...extra });
    };
    add("routes");
    add("highlight");
    add("trail", EMPTY, { lineMetrics: true });
    add("stops");
    add("focus-stops");
    add("parks");
    add("buses");
    add("user");
    add("plan-points");
    add("plan");

    map.addLayer(
      {
        id: "routes-line",
        type: "line",
        source: "routes",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.2, 13, 2.4, 16, 4],
          "line-opacity": 0.6,
        },
      },
      firstSymbol,
    );
    map.addLayer(
      {
        id: "highlight-casing",
        type: "line",
        source: "highlight",
        filter: ["!=", ["get", "walk"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": dark ? "#0b1118" : "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 15, 10] },
      },
      firstSymbol,
    );
    map.addLayer(
      {
        id: "highlight-line",
        type: "line",
        source: "highlight",
        filter: ["!=", ["get", "walk"], true],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": ["get", "color"], "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 15, 6] },
      },
      firstSymbol,
    );
    map.addLayer(
      {
        id: "buildings-3d",
        type: "fill-extrusion",
        source: "openmaptiles",
        "source-layer": "building",
        minzoom: 13.5,
        filter: ["!=", ["get", "hide_3d"], true],
        layout: { visibility: "none" },
        paint: {
          "fill-extrusion-color": dark ? "#2b3646" : "#dfe4ea",
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 6],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.85,
        },
      },
      firstSymbol,
    );
    // a planned journey: one bright glowing line from start to destination
    map.addLayer(
      {
        id: "plan-glow",
        type: "line",
        source: "plan",
        filter: ["==", ["geometry-type"], "LineString"],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": PLAN_COLOR, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 12, 15, 22], "line-blur": 8, "line-opacity": 0.5 },
      },
      firstSymbol,
    );
    map.addLayer(
      {
        id: "plan-casing",
        type: "line",
        source: "plan",
        filter: ["all", ["==", ["geometry-type"], "LineString"], ["!=", ["get", "walk"], true]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 6, 15, 11] },
      },
      firstSymbol,
    );
    map.addLayer(
      {
        id: "plan-line",
        type: "line",
        source: "plan",
        filter: ["all", ["==", ["geometry-type"], "LineString"], ["!=", ["get", "walk"], true]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": PLAN_COLOR, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 3.5, 15, 7] },
      },
      firstSymbol,
    );
    map.addLayer(
      {
        id: "plan-walk",
        type: "line",
        source: "plan",
        filter: ["all", ["==", ["geometry-type"], "LineString"], ["==", ["get", "walk"], true]],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": PLAN_COLOR, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 4, 15, 7], "line-dasharray": [0.1, 1.8] },
      },
      firstSymbol,
    );
    map.addLayer({
      id: "plan-changes",
      type: "circle",
      source: "plan",
      filter: ["==", ["geometry-type"], "Point"],
      paint: { "circle-radius": 6.5, "circle-color": "#ffffff", "circle-stroke-color": PLAN_COLOR, "circle-stroke-width": 3.5 },
    });
    map.addLayer({
      id: "highlight-walk",
      type: "line",
      source: "highlight",
      filter: ["==", ["get", "walk"], true],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": dark ? "#a3afbe" : "#455264", "line-width": 4, "line-dasharray": [0.2, 1.8] },
    });
    map.addLayer({
      id: "trail",
      type: "line",
      source: "trail",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-width": 5,
        "line-gradient": ["interpolate", ["linear"], ["line-progress"], 0, "rgba(0,114,187,0)", 1, "rgba(0,114,187,0.85)"],
      },
    });
    map.addLayer({
      id: "stops-circle",
      type: "circle",
      source: "stops",
      minzoom: 13.2,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 2.5, 16, 5.5],
        "circle-color": dark ? "#121a24" : "#ffffff",
        "circle-stroke-color": dark ? "#a3afbe" : "#455264",
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 13, 1, 16, 2],
      },
    });
    map.addLayer({
      id: "stops-label",
      type: "symbol",
      source: "stops",
      minzoom: 15.6,
      layout: {
        "text-field": ["get", "name"],
        "text-font": FONT,
        "text-size": 11,
        "text-offset": [0, 1.1],
        "text-anchor": "top",
        "text-max-width": 8,
        "text-optional": true,
      },
      paint: {
        "text-color": dark ? "#c9d3df" : "#334155",
        "text-halo-color": dark ? "#0b1118" : "#ffffff",
        "text-halo-width": 1.4,
      },
    });
    map.addLayer({
      id: "focus-stops",
      type: "circle",
      source: "focus-stops",
      minzoom: 11,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 3, 16, 6.5],
        "circle-color": dark ? "#121a24" : "#ffffff",
        "circle-stroke-color": ["coalesce", ["get", "color"], "#0072bb"],
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 11, 1.5, 16, 3],
      },
    });
    map.addLayer({
      id: "parks",
      type: "symbol",
      source: "parks",
      layout: {
        "icon-image": dark ? "park|1" : "park|0",
        "icon-size": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 14, 0.95],
        "icon-allow-overlap": true,
        "text-field": ["step", ["zoom"], "", 12.3, ["get", "name"]],
        "text-font": FONT,
        "text-size": 12,
        "text-offset": [0, 1.35],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: {
        "text-color": dark ? "#e8eef5" : "#0d1726",
        "text-halo-color": dark ? "#0b1118" : "#ffffff",
        "text-halo-width": 1.6,
      },
    });
    map.addLayer({
      id: "user",
      type: "circle",
      source: "user",
      paint: {
        "circle-radius": 7,
        "circle-color": "#1a73e8",
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 3,
      },
    });
    map.addLayer({
      id: "plan-points",
      type: "circle",
      source: "plan-points",
      paint: {
        "circle-radius": 8,
        "circle-color": ["match", ["get", "end"], "from", "#12823b", "#c62828"],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 3,
      },
    });
    // real (LIVE) buses glow, so one stands out among hundreds of demo buses at any zoom
    map.addLayer({
      id: "bus-live-glow",
      type: "circle",
      source: "buses",
      filter: ["==", ["get", "kind"], "live"],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 11, 13, 20, 16, 30],
        "circle-color": "#30d158",
        "circle-opacity": 0.3,
        "circle-stroke-color": "#30d158",
        "circle-stroke-width": 3,
        "circle-stroke-opacity": 0.95,
        "circle-pitch-alignment": "map",
      },
    });
    map.addLayer({
      id: "bus-dot",
      type: "circle",
      source: "buses",
      maxzoom: 13,
      paint: {
        "circle-radius": ["case", ["==", ["get", "kind"], "live"], ["interpolate", ["linear"], ["zoom"], 10, 5.5, 13, 7], ["interpolate", ["linear"], ["zoom"], 10, 2.5, 13, 4.5]],
        "circle-color": ["case", ["==", ["get", "kind"], "demo"], dark ? "#18222e" : "#ffffff", ["get", "color"]],
        "circle-stroke-color": ["case", ["==", ["get", "kind"], "live"], "#ffffff", ["get", "color"]],
        "circle-stroke-width": ["case", ["==", ["get", "kind"], "demo"], 1.6, ["==", ["get", "kind"], "live"], 2, 1],
      },
      layout: { "circle-sort-key": ["get", "sort"] },
    });
    map.addLayer({
      id: "bus-arrow",
      type: "symbol",
      source: "buses",
      minzoom: 13,
      layout: {
        "icon-image": ["get", "arrow"],
        "icon-rotate": ["get", "heading"],
        "icon-rotation-alignment": "map",
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "symbol-sort-key": ["get", "sort"],
      },
    });
    map.addLayer({
      id: "bus-pill",
      type: "symbol",
      source: "buses",
      minzoom: 13,
      layout: {
        "icon-image": ["get", "icon"],
        "icon-size": ["interpolate", ["linear"], ["zoom"], 13, 0.8, 16, 1],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true,
        "symbol-sort-key": ["get", "sort"],
        "symbol-z-order": "source",
      },
    });
    styleReady = true;
    applyLook(false);
    syncStatic();
    syncFocus(true);
    syncUser();
    frame();
  }

  /** Satellite / 3D: base map visibility, terrain, globe, sky and gestures. */
  function applyLook(animate3d: boolean) {
    if (!styleReady) return;
    const { mapStyle, view3d } = useApp.getState();
    const sat = mapStyle === "satellite";
    map.setLayoutProperty("satellite", "visibility", sat ? "visible" : "none");
    for (const l of basemap) {
      let vis = l.vis;
      if (sat && (l.type === "fill" || l.type === "line" || l.type === "fill-extrusion")) vis = "none";
      if (view3d && l.id === "building") vis = "none"; // replaced by the 3D buildings
      if (map.getLayer(l.id)) map.setLayoutProperty(l.id, "visibility", vis);
    }
    map.setLayoutProperty("buildings-3d", "visibility", view3d ? "visible" : "none");
    map.setPaintProperty("routes-line", "line-opacity", highlightKey ? 0.16 : baseRouteOpacity());
    if (view3d) {
      map.setTerrain({ source: "terrain", exaggeration: TERRAIN_EXAGGERATION });
      map.setProjection({ type: "globe" });
      map.setSky({
        "sky-color": dark ? "#0a1a2e" : "#78b6e8",
        "horizon-color": dark ? "#1c2c42" : "#d9ecfa",
        "fog-color": dark ? "#0b1118" : "#eef2f6",
        "sky-horizon-blend": 0.6,
        "horizon-fog-blend": 0.5,
        "fog-ground-blend": 0.35,
        "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 8, 1, 11, 0],
      });
      map.dragRotate.enable();
      map.touchPitch.enable();
      map.touchZoomRotate.enableRotation();
      if (animate3d) map.easeTo({ pitch: 58, bearing: map.getBearing() === 0 ? -18 : map.getBearing(), duration: 1200 });
    } else {
      map.setTerrain(null);
      map.setProjection({ type: "mercator" });
      map.dragRotate.disable();
      map.touchPitch.disable();
      map.touchZoomRotate.disableRotation();
      if (animate3d || map.getPitch() > 0 || map.getBearing() !== 0) map.easeTo({ pitch: 0, bearing: 0, duration: animate3d ? 800 : 0 });
    }
  }

  function baseRouteOpacity() {
    return useApp.getState().mapStyle === "satellite" ? 0.85 : 0.6;
  }

  function gotoView(target: "kigali" | "rwanda") {
    const padding = pad(24);
    if (target === "rwanda") {
      map.fitBounds(RWANDA_BOUNDS, { padding, duration: 1600 });
      return;
    }
    const ix = useApp.getState().net;
    if (!ix) return;
    const b = new ml.LngLatBounds([ix.net.stops[0].lon, ix.net.stops[0].lat], [ix.net.stops[0].lon, ix.net.stops[0].lat]);
    for (const s of ix.net.stops) b.extend([s.lon, s.lat]);
    map.fitBounds(b, { padding, duration: 1600 });
  }

  function syncStatic() {
    const ix = useApp.getState().net;
    if (!ix || !styleReady) return;
    src("routes")?.setData(routeFeatures(ix));
    src("stops")?.setData(stopFeatures(ix));
    src("parks")?.setData(parkFeatures(ix));
  }

  function syncUser() {
    const pos = useApp.getState().userPos;
    src("user")?.setData(pos ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: pos } }] } : EMPTY);
  }

  function frameCamera(focus: Focus, ix: NetIndex, fleet: Vehicle[]) {
    const padding = pad(24);
    const fly = (center: LngLat, zoom: number) => map.flyTo({ center, zoom: Math.max(map.getZoom(), zoom), padding, duration: 900, essential: true });
    switch (focus.kind) {
      case "stop": {
        const s = ix.net.stops[focus.stop];
        if (s) fly([s.lon, s.lat], 15.8);
        break;
      }
      case "park": {
        const p = ix.parkById.get(focus.id);
        if (p) fly([p.lon, p.lat], 15.3);
        break;
      }
      case "near":
        fly(focus.at, 15.4);
        break;
      case "bus": {
        const v = fleet.find((x) => x.id === focus.id);
        if (v) fly(v.pos, 15);
        break;
      }
      case "route": {
        const pids = focusPatterns(ix, focus, fleet);
        const pts = pids.flatMap((pid) => ix.patterns.get(pid)?.line ?? []);
        if (pts.length) {
          const b = new ml.LngLatBounds(pts[0], pts[0]);
          for (const p of pts) b.extend(p);
          map.fitBounds(b, { padding, duration: 900, maxZoom: 15 });
        }
        break;
      }
    }
  }

  function syncPlan(focus: Extract<Focus, { kind: "plan" }>) {
    // the whole journey, start to destination, in one bright colour; dots where you get on or off
    src("highlight")?.setData(EMPTY);
    const rides = focus.segments.filter((sg) => !sg.walk && sg.coords.length > 1);
    src("plan")?.setData({
      type: "FeatureCollection",
      features: [
        ...focus.segments.map((sg) => ({
          type: "Feature" as const,
          properties: { walk: sg.walk },
          geometry: { type: "LineString" as const, coordinates: sg.coords },
        })),
        ...rides
          .flatMap((sg) => [sg.coords[0], sg.coords[sg.coords.length - 1]])
          .map((p) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: p } })),
      ],
    });
    planActive = focus.segments.length > 0;
    src("focus-stops")?.setData(EMPTY);
    src("plan-points")?.setData({
      type: "FeatureCollection",
      features: (["from", "to"] as const).flatMap((end) => {
        const p = focus[end];
        return p ? [{ type: "Feature" as const, properties: { end }, geometry: { type: "Point" as const, coordinates: p } }] : [];
      }),
    });
    map.setPaintProperty("routes-line", "line-opacity", focus.segments.length ? 0.16 : baseRouteOpacity());
    dimStops(focus.segments.length > 0);
  }

  /** Fade unrelated stops while a route or journey is highlighted. */
  function dimStops(dim: boolean) {
    map.setPaintProperty("stops-circle", "circle-opacity", dim ? 0.3 : 1);
    map.setPaintProperty("stops-circle", "circle-stroke-opacity", dim ? 0.3 : 1);
    map.setPaintProperty("stops-label", "text-opacity", dim ? 0.4 : 1);
  }

  function syncFocus(moveCamera: boolean) {
    const st = useApp.getState();
    const ix = st.net;
    if (!ix || !styleReady) return;
    if (st.focus.kind === "plan") {
      if (st.focus.key !== highlightKey || moveCamera) {
        const first = highlightKey !== st.focus.key;
        highlightKey = st.focus.key;
        syncPlan(st.focus);
        const pts = [...st.focus.segments.flatMap((sg) => sg.coords), ...(st.focus.from ? [st.focus.from] : []), ...(st.focus.to ? [st.focus.to] : [])];
        if (pts.length && first) {
          const b = new ml.LngLatBounds(pts[0], pts[0]);
          for (const p of pts) b.extend(p);
          map.fitBounds(b, { padding: pad(30), duration: 900, maxZoom: 15.5 });
        }
      }
      return;
    }
    src("plan-points")?.setData(EMPTY);
    if (planActive) {
      src("plan")?.setData(EMPTY);
      planActive = false;
    }
    const fleet = computeFleet(ix, st.live, st.demoMode, Date.now()).all;
    const pids = focusPatterns(ix, st.focus, fleet);
    const key = pids.join(",");
    if (key !== highlightKey || moveCamera) {
      highlightKey = key;
      src("highlight")?.setData({
        type: "FeatureCollection",
        features: pids.flatMap((pid) => {
          const g = ix.patterns.get(pid);
          return g ? [{ type: "Feature" as const, properties: { color: g.route.color }, geometry: { type: "LineString" as const, coordinates: g.line } }] : [];
        }),
      });
      const stopSet = new Set<number>(pids.flatMap((pid) => ix.patterns.get(pid)?.pattern.stops ?? []));
      if (st.focus.kind === "stop") stopSet.add(st.focus.stop);
      const color = pids.length ? ix.patterns.get(pids[0])?.route.color : undefined;
      const fs = stopFeatures(ix, stopSet);
      for (const f of fs.features) (f.properties as Record<string, unknown>).color = color;
      src("focus-stops")?.setData(fs);
      map.setPaintProperty("routes-line", "line-opacity", pids.length ? 0.16 : baseRouteOpacity());
      dimStops(pids.length > 0);
    }
    if (moveCamera) {
      if (st.focus.kind === "none" && !framedNetwork) {
        framedNetwork = true;
        if (st.view3d) {
          // the cinematic opening: Kigali's hills tilted towards the horizon, the city centre in view
          const small = container.clientWidth < 768;
          map.jumpTo({ center: KIGALI_CENTER, zoom: small ? 11.9 : 12.5, pitch: small ? 60 : 64, bearing: -18, padding: pad(0) });
        } else {
          const b = new ml.LngLatBounds([ix.net.stops[0].lon, ix.net.stops[0].lat], [ix.net.stops[0].lon, ix.net.stops[0].lat]);
          for (const s of ix.net.stops) b.extend([s.lon, s.lat]);
          map.fitBounds(b, { padding: pad(20), duration: 0 });
        }
      } else frameCamera(st.focus, ix, fleet);
    }
  }

  function frame() {
    if (destroyed || !styleReady) return;
    const st = useApp.getState();
    const ix = st.net;
    if (!ix) return;
    const now = Date.now();
    const fleet = computeFleet(ix, st.live, st.demoMode, now).all;
    const features: GeoJSON.Feature[] = [];
    const drawn = new Map<string, ShownBus>();
    let followPos: LngLat | null = null;
    for (const v of fleet) {
      const g = ix.patterns.get(v.patternId);
      if (!g) continue;
      let pos = v.pos;
      let heading = v.heading;
      let alongNow = v.along;
      if (v.kind === "live") {
        // glide towards the extrapolated position instead of jumping on each new fix
        const target = extrapolate(v, g, now).along;
        const prev = display.get(v.id);
        const along = prev == null || Math.abs(target - prev) > 400 ? target : prev + (target - prev) * 0.25;
        display.set(v.id, along);
        alongNow = along;
        const at = pointAt(g.line, g.cum, along);
        pos = at.pos;
        heading = at.heading;
      }
      if (st.follow === v.id) followPos = pos;
      drawn.set(v.id, { v, pos, along: alongNow });
      features.push({
        type: "Feature",
        properties: {
          id: v.id,
          icon: `bus|${v.ref}|${g.route.color}|${v.kind}|${dark ? 1 : 0}`,
          arrow: `arrow|${g.route.color}`,
          color: g.route.color,
          kind: v.kind,
          heading,
          sort: (v.kind === "live" ? 3 : v.kind === "estimated" ? 2 : 1) + (st.focus.kind === "bus" && st.focus.id === v.id ? 10 : 0),
        },
        geometry: { type: "Point", coordinates: pos },
      });
    }
    src("buses")?.setData({ type: "FeatureCollection", features });
    shown = drawn;
    // the journey line breathes gently so it stands out on any background
    if (planActive) map.setPaintProperty("plan-glow", "line-opacity", 0.32 + 0.28 * (0.5 + 0.5 * Math.sin(now / 420)));
    // the LIVE glow breathes (stays still for people who ask for less motion)
    if (map.getLayer("bus-live-glow") && !document.documentElement.classList.contains("reduce-motion") && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      map.setPaintProperty("bus-live-glow", "circle-opacity", 0.15 + 0.3 * (0.5 + 0.5 * Math.sin(now / 520)));
    updateHover(now);

    // follow mode: keep the camera on the bus and draw a fading trail behind it
    if (st.follow && followPos) {
      if (trailFor !== st.follow) {
        trail = [];
        trailFor = st.follow;
      }
      const last = trail[trail.length - 1];
      if (!last || Math.abs(last[0] - followPos[0]) + Math.abs(last[1] - followPos[1]) > 0.00002) {
        trail.push(followPos);
        if (trail.length > 120) trail.shift();
      }
      if (now - lastFollowMove > 800) {
        lastFollowMove = now;
        map.easeTo({ center: followPos, duration: 750, padding: pad(24) });
      }
    } else if (trail.length) {
      trail = [];
      trailFor = null;
    }
    src("trail")?.setData(
      trail.length > 1 ? { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: trail } }] } : EMPTY,
    );
  }

  // ---------- hover cards (computers with a mouse; on phones a tap opens the same details) ----------
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const popup = canHover ? new ml.Popup({ closeButton: false, closeOnClick: false, className: "kc-pop", maxWidth: "290px", offset: 16 }) : null;
  let hover: { kind: "bus" | "park"; id: string } | null = null;
  let hoverDrawnAt = 0;
  /** the card opens on the side that keeps it clear of the side panel, search bar and bottom sheet */
  const fitPopup = () => popup?.setPadding(pad(8));
  fitPopup();

  function hideHover() {
    hover = null;
    popup?.remove();
  }

  /** Keep the card on its bus (which moves) and refresh the minutes every second. */
  function updateHover(now: number, force = false) {
    if (!popup || !hover) return;
    const st = useApp.getState();
    const ix = st.net;
    if (!ix) return;
    const t = translator(st.locale ?? "en");
    if (hover.kind === "bus") {
      const b = shown.get(hover.id);
      if (!b) return hideHover();
      popup.setLngLat(b.pos);
      if (force || now - hoverDrawnAt > 1000) {
        popup.setDOMContent(busCard(ix, b.v, b.along, now, t));
        hoverDrawnAt = now;
      }
    } else {
      const park = ix.parkById.get(hover.id);
      if (!park) return hideHover();
      popup.setLngLat([park.lon, park.lat]);
      if (force || now - hoverDrawnAt > 2000) {
        const card = parkCard(ix, hover.id, [...shown.values()], t);
        if (card) popup.setDOMContent(card);
        hoverDrawnAt = now;
      }
    }
    if (!popup.isOpen()) popup.addTo(map);
  }

  if (popup) {
    map.on("mousemove", (e) => {
      const { x, y } = e.point;
      const layers = ["bus-pill", "bus-dot", "parks"].filter((l) => map.getLayer(l));
      const hits = map.queryRenderedFeatures(
        [
          [x - 8, y - 8],
          [x + 8, y + 8],
        ],
        { layers },
      );
      // a bus park is usually covered by its own buses: pointing at the park icon itself shows the park
      const onPark = map.getLayer("parks") ? map.queryRenderedFeatures(e.point, { layers: ["parks"] })[0] : undefined;
      const bus = hits.find((h) => h.layer.id === "bus-pill" || h.layer.id === "bus-dot");
      const park = onPark ?? hits.find((h) => h.layer.id === "parks");
      const next =
        park && (onPark || !bus) ? { kind: "park" as const, id: String(park.properties.id) } : bus ? { kind: "bus" as const, id: String(bus.properties.id) } : null;
      if (!next) {
        if (hover) hideHover();
        return;
      }
      if (!hover || hover.kind !== next.kind || hover.id !== next.id) {
        hover = next;
        updateHover(Date.now(), true);
      }
    });
    map.getCanvas().addEventListener("mouseleave", hideHover);
  }

  const timer = setInterval(() => {
    if (!document.hidden) frame();
  }, FRAME_MS);

  map.on("style.load", () => {
    styleReady = false;
    install();
  });

  // taps: buses first, then bus parks, then stops (with a finger-sized hit box)
  map.on("click", (e) => {
    const { x, y } = e.point;
    const box: [[number, number], [number, number]] = [
      [x - 14, y - 14],
      [x + 14, y + 14],
    ];
    const layers = ["bus-pill", "bus-dot", "parks", "stops-circle", "focus-stops"].filter((l) => map.getLayer(l));
    const hits = map.queryRenderedFeatures(box, { layers });
    const pick = (layer: string) => hits.find((h) => h.layer.id === layer);
    const bus = pick("bus-pill") ?? pick("bus-dot");
    if (bus) return nav(`/bus/${encodeURIComponent(String(bus.properties.id))}`);
    const park = pick("parks");
    if (park) return nav(`/park/${park.properties.id}`);
    const stop = pick("stops-circle") ?? pick("focus-stops");
    if (stop) return nav(`/stop/${stop.properties.id}`);
  });
  for (const l of ["bus-pill", "bus-dot", "parks", "stops-circle", "focus-stops"]) {
    map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"));
    map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""));
  }
  // tell the UI (compass) when the map turns or tilts
  if (onCamera) {
    let queued = false;
    const emit = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        onCamera({ bearing: map.getBearing(), pitch: map.getPitch() });
      });
    };
    map.on("rotate", emit);
    map.on("pitch", emit);
  }

  // dragging the map stops follow mode
  map.on("dragstart", () => {
    if (useApp.getState().follow) useApp.getState().set({ follow: null });
  });

  const unsub = useApp.subscribe((s, prev) => {
    if (s.net !== prev.net) {
      syncStatic();
      syncFocus(true);
    }
    if (s.focus !== prev.focus) syncFocus(true);
    if (s.userPos !== prev.userPos) syncUser();
    if (s.live !== prev.live || s.demoMode !== prev.demoMode) syncFocus(false);
    if (s.mapStyle !== prev.mapStyle) applyLook(false);
    if (s.view3d !== prev.view3d) applyLook(true);
    if (s.cameraGoto && s.cameraGoto !== prev.cameraGoto) gotoView(s.cameraGoto.target);
  });

  return {
    destroy() {
      destroyed = true;
      clearInterval(timer);
      unsub();
      map.remove();
    },
    setDark(d: boolean) {
      if (d === dark) return;
      dark = d;
      styleReady = false;
      map.setStyle(d ? STYLES.dark : STYLES.light, { diff: false });
    },
    setInsets(i) {
      insets = i;
      fitPopup();
    },
    resetNorth() {
      map.easeTo({ bearing: 0, duration: 600 });
    },
  };
}
