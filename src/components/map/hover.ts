// Hover cards for the map (mouse only): a bus on the road, or a bus park.
// Built as DOM nodes with textContent, so names from OpenStreetMap can never inject markup.
import { etaMinutes, etaSeconds, nextStopIndex } from "@/core/eta.ts";
import { busTo } from "@/core/network.ts";
import { haversine, type LngLat } from "@/core/geo.ts";
import type { NetIndex } from "@/core/network.ts";
import type { RouteInfo } from "@/core/types.ts";
import type { Vehicle } from "@/core/vehicles.ts";
import type { TFn } from "@/i18n/index.ts";

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function chip(route: Pick<RouteInfo, "ref" | "color">): HTMLElement {
  const c = el("span", "kc-chip", route.ref);
  c.style.background = route.color;
  return c;
}

function tag(kind: Vehicle["kind"], t: TFn): HTMLElement {
  return el("span", `kc-tag kc-tag-${kind}`, kind === "live" ? t("tag.live") : kind === "estimated" ? `≈ ${t("tag.estimated")}` : t("tag.demo"));
}

/** Card for a bus: where it comes from, where it goes, minutes to its next stop. */
export function busCard(ix: NetIndex, v: Vehicle, along: number, now: number, t: TFn): HTMLElement {
  const g = ix.patterns.get(v.patternId)!;
  const p = g.pattern;
  const root = el("div", "kc-card");

  const head = el("div", "kc-head");
  head.append(chip(g.route), el("strong", "kc-dest", `→ ${busTo(ix, g, v)}`), tag(v.kind, t));
  root.append(
    head,
    el(
      "div",
      "kc-line kc-muted",
      v.kind === "estimated" && v.departs ? t("bus.leftAgo", { place: p.from, n: Math.max(0, Math.round((now - v.departs) / 60000)) }) : t("bus.from", { place: p.from }),
    ),
  );

  const last = p.stops.length - 1;
  let status: string;
  if (v.status === "layover" && v.departs && v.departs > now) {
    status = `${t("bus.atPark", { place: p.from })} · ${t("bus.leavesIn", { n: Math.max(0, Math.round((v.departs - now) / 60000)) })}`;
  } else if (along >= p.dists[last] - 15) {
    status = t("bus.arrived");
  } else {
    const k = nextStopIndex(g, along);
    const stop = ix.net.stops[p.stops[k]];
    const name = stop.approx ? t("stop.nearPlace", { place: stop.name }) : stop.name;
    const eta = etaSeconds(v, g, k, now);
    // same minutes as the stop boards; no minutes at all if the bus's position is too old
    status =
      eta == null ? t("hover.nextStop", { stop: name }) : eta < 60 ? t("hover.arriving", { stop: name }) : t("hover.nextStopIn", { stop: name, min: etaMinutes(eta) });
  }
  root.append(el("div", `kc-line kc-strong kc-${v.kind}`, status));
  if (v.crowding) root.append(el("div", "kc-line kc-muted", t(`crowd.${v.crowding}`)));
  root.append(el("div", "kc-foot", t("hover.click")));
  return root;
}

export interface ShownBus {
  v: Vehicle;
  pos: LngLat;
  along: number;
}

/** Card for a bus park: every bus inside it right now, grouped by route and direction. */
export function parkCard(ix: NetIndex, parkId: string, shown: ShownBus[], t: TFn): HTMLElement | null {
  const park = ix.parkById.get(parkId);
  if (!park) return null;
  const inside = shown.filter((b) => haversine(b.pos, [park.lon, park.lat]) <= park.radius);
  const root = el("div", "kc-card");
  root.append(el("strong", "kc-title", park.name));
  root.append(el("div", "kc-line kc-muted", inside.length ? t("hover.parkCount", { n: inside.length }) : t("hover.parkNone")));

  // group: same route direction, and whether it just arrived or is about to leave
  const groups = new Map<string, { b: ShownBus; arrived: boolean; live: number; estimated: number; demo: number }>();
  for (const b of inside) {
    const p = ix.patterns.get(b.v.patternId)!.pattern;
    // a bus whose trip ends at this park has arrived (or is pulling in), not leaving
    const end = ix.net.stops[p.stops[p.stops.length - 1]];
    const endsHere = haversine([end.lon, end.lat], [park.lon, park.lat]) <= park.radius + 100;
    const arrived = b.along >= p.dists[p.stops.length - 1] - 15 || (endsHere && b.v.status !== "layover");
    const key = `${p.id}|${arrived}`;
    const gr = groups.get(key) ?? { b, arrived, live: 0, estimated: 0, demo: 0 };
    gr[b.v.kind]++;
    groups.set(key, gr);
  }
  const rows = [...groups.values()].sort((a, b) => b.live + b.estimated + b.demo - (a.live + a.estimated + a.demo));
  const list = el("div", "kc-list");
  for (const gr of rows.slice(0, 8)) {
    const g = ix.patterns.get(gr.b.v.patternId)!;
    const row = el("div", "kc-row");
    row.append(chip(g.route));
    row.append(el("span", "kc-row-text", gr.arrived ? `${t("bus.from", { place: g.pattern.from })} · ${t("bus.arrived")}` : `→ ${g.pattern.to}`));
    const n = gr.live + gr.estimated + gr.demo;
    if (n > 1) row.append(el("span", "kc-count", `×${n}`));
    row.append(tag(gr.live ? "live" : gr.estimated ? "estimated" : "demo", t));
    list.append(row);
  }
  if (rows.length) root.append(list);
  if (rows.length > 8) root.append(el("div", "kc-line kc-muted", t("hover.more", { n: rows.length - 8 })));
  root.append(el("div", "kc-foot", t("hover.click")));
  return root;
}
