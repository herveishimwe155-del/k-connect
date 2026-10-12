"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Place } from "@/core/types.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconBack, IconPark, IconPlace, IconStop } from "./icons.tsx";
import { RouteChip } from "./ui.tsx";

export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Higher is better: exact > prefix > word prefix > contains. */
export function score(hay: string, q: string): number {
  if (!q) return 0;
  if (hay === q) return 100;
  if (hay.startsWith(q)) return 80;
  if (hay.split(" ").some((w) => w.startsWith(q))) return 60;
  if (hay.includes(q)) return 40;
  return 0;
}

export async function loadPlaces(): Promise<Place[]> {
  const st = useApp.getState();
  if (st.places) return st.places;
  try {
    const res = await fetch("/data/places.json");
    const places: Place[] = await res.json();
    st.set({ places });
    return places;
  } catch {
    return [];
  }
}

export interface Picked {
  name: string;
  lat: number;
  lon: number;
}

export default function SearchOverlay({ onClose, onPick }: { onClose: () => void; onPick?: (p: Picked | "me") => void }) {
  const t = useT();
  const router = useRouter();
  const ix = useApp((s) => s.net);
  const places = useApp((s) => s.places);
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    loadPlaces();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const results = useMemo(() => {
    const nq = norm(q);
    if (!ix || !nq) return null;
    const routes = ix.net.routes
      .map((r) => ({ r, s: Math.max(r.ref.startsWith(nq) ? 90 : 0, score(norm(r.name), nq), r.altCode ? score(norm(r.altCode), nq) : 0) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 6);
    const parks = ix.net.parks
      .map((p) => ({ p, s: score(norm(p.name), nq) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 4);
    const seen = new Set<string>();
    const stops = ix.net.stops
      .map((s, i) => ({ s, i, sc: score(norm(s.name), nq) }))
      .filter((x) => x.sc > 0)
      .sort((a, b) => b.sc - a.sc)
      .filter((x) => {
        const k = x.s.name; // one row per name; the stop page links to the other side of the road
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 8);
    const pl = (places ?? [])
      .map((p) => ({ p, s: score(norm(p.n), nq) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 8);
    return { routes, parks, stops, places: pl };
  }, [q, ix, places]);

  const go = (href: string, picked?: Picked) => {
    onClose();
    if (onPick && picked) onPick(picked);
    else router.push(href);
  };
  // phones get the simple step-by-step page; computers the planner beside the map
  const toPlan = (p: Picked) => `${window.innerWidth < 768 ? "/go" : "/plan"}?to=${p.lat.toFixed(5)},${p.lon.toFixed(5)}&toName=${encodeURIComponent(p.name)}`;
  const empty = results && !results.routes.length && !results.parks.length && !results.stops.length && !results.places.length;

  return (
    <div className="glass-strong rise fixed inset-0 z-50 flex flex-col md:inset-auto md:top-3 md:left-[100px] md:h-[min(640px,calc(100dvh-24px))] md:w-[420px] md:rounded-[28px]">
      <div className="flex items-center gap-2 border-b border-line p-3">
        <button type="button" onClick={onClose} aria-label={t("common.back")} className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-card-hover">
          <IconBack />
        </button>
        <input
          ref={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("map.search")}
          className="h-11 min-w-0 flex-1 rounded-xl bg-card px-3.5 text-[16px] outline-none focus:ring-2 focus:ring-brand"
          enterKeyHint="search"
        />
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-6">
        {empty && <p className="p-4 text-sm text-muted">{t("search.none")}</p>}
        {onPick && (
          <Group title="GPS">
            <Item onClick={() => { onClose(); onPick("me"); }} icon={<IconPlace className="text-brand" />} title={t("plan.myLocation")} sub={t("map.locate")} />
          </Group>
        )}
        {!onPick && results && results.routes.length > 0 && (
          <Group title={t("search.routes")}>
            {results.routes.map(({ r }) => (
              <Item key={r.ref} onClick={() => go(`/route/${r.ref}`)} icon={<RouteChip route={r} size="sm" />} title={r.name} sub={r.operator} />
            ))}
          </Group>
        )}
        {results && results.parks.length > 0 && (
          <Group title={t("search.parks")}>
            {results.parks.map(({ p }) => (
              <Item key={p.id} onClick={() => go(`/park/${p.id}`, { name: p.name, lat: p.lat, lon: p.lon })} icon={<IconPark className="text-brand" />} title={p.name} sub={t("park.title")} />
            ))}
          </Group>
        )}
        {results && results.stops.length > 0 && (
          <Group title={t("search.stops")}>
            {results.stops.map(({ s }) => (
              <Item
                key={s.id}
                onClick={() => go(`/stop/${s.id}`, { name: s.approx ? t("stop.nearPlace", { place: s.name }) : s.name, lat: s.lat, lon: s.lon })}
                icon={<IconStop className="text-muted" />}
                title={s.approx ? t("stop.nearPlace", { place: s.name }) : s.name}
                sub={t("stop.title")}
              />
            ))}
          </Group>
        )}
        {results && results.places.length > 0 && (
          <Group title={t("search.places")}>
            {results.places.map(({ p }) => (
              <Item
                key={`${p.n}${p.lat}`}
                onClick={() => go(toPlan({ name: p.n, lat: p.lat, lon: p.lon }), { name: p.n, lat: p.lat, lon: p.lon })}
                icon={<IconPlace className="text-muted" />}
                title={p.n}
                sub={p.t.replaceAll("_", " ")}
              />
            ))}
          </Group>
        )}
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-3">
      <h3 className="px-3 pb-1 footnote font-semibold text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Item({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-13 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-card-hover">
      <span className="flex w-10 shrink-0 justify-center">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{title}</span>
        <span className="block truncate text-xs text-muted capitalize">{sub}</span>
      </span>
    </button>
  );
}
