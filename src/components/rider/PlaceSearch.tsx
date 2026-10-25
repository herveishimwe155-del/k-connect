"use client";
// Choosing a place, full screen: type a stop, bus park, neighbourhood or landmark — or tap my location,
// one of my places, a recent place or a bus park. Used for "to", "from", and setting home / work.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useApp, useT, type SavedPlace } from "@/lib/store.ts";
import {
  IconBack,
  IconChevron,
  IconClock,
  IconClose,
  IconHome,
  IconLocate,
  IconPark,
  IconPlace,
  IconSearch,
  IconStar,
  IconStop,
  IconWork,
} from "../icons.tsx";
import { loadPlaces, norm, score } from "../SearchOverlay.tsx";

export interface Spot {
  name: string;
  lat: number;
  lon: number;
  kind: "park" | "stop" | "place" | "home" | "work" | "fav" | "recent";
}

/** Bus parks first, then stops (one per name), then neighbourhoods and landmarks. */
function useSpotSearch(q: string): Spot[] {
  const ix = useApp((s) => s.net);
  const places = useApp((s) => s.places);
  useEffect(() => {
    loadPlaces();
  }, []);
  return useMemo(() => {
    const nq = norm(q);
    if (!ix || nq.length < 2) return [];
    const parks = ix.net.parks.map((p) => ({
      x: { name: p.name, lat: p.lat, lon: p.lon, kind: "park" as const },
      s: score(norm(p.name), nq) + 5,
    }));
    const seen = new Set<string>();
    const stops = ix.net.stops
      .map((s) => ({ x: { name: s.name, lat: s.lat, lon: s.lon, kind: "stop" as const }, s: score(norm(s.name), nq) }))
      .filter((r) => r.s > 0 && !seen.has(r.x.name) && seen.add(r.x.name));
    const pl = (places ?? []).map((p) => ({ x: { name: p.n, lat: p.lat, lon: p.lon, kind: "place" as const }, s: score(norm(p.n), nq) }));
    return [...parks, ...stops, ...pl]
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 10)
      .map((r) => r.x);
  }, [q, ix, places]);
}

export function SpotIcon({ kind, size = 22 }: { kind: Spot["kind"]; size?: number }) {
  const map = {
    park: IconPark,
    stop: IconStop,
    place: IconPlace,
    home: IconHome,
    work: IconWork,
    fav: IconStar,
    recent: IconClock,
  } as const;
  const Icon = map[kind];
  return <Icon size={size} className={kind === "place" || kind === "recent" ? "text-muted" : "text-brand"} />;
}

function Row({ icon, title, sub, onClick }: { icon: ReactNode; title: string; sub?: string; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-card-hover active:scale-100 active:bg-card-hover"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-medium">{title}</span>
          {sub && <span className="block truncate text-[13px] text-muted">{sub}</span>}
        </span>
        <IconChevron size={18} className="shrink-0 text-faint" />
      </button>
    </li>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      {title && <h2 className="footnote mb-2 px-1 font-semibold text-muted">{title}</h2>}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card">{children}</ul>
    </section>
  );
}

export default function PlaceSearch({
  title,
  onPick,
  onClose,
  onMyLocation,
}: {
  title: string;
  onPick: (s: Spot) => void;
  onClose: () => void;
  /** offered first when choosing where you start from */
  onMyLocation?: () => void;
}) {
  const t = useT();
  const [q, setQ] = useState("");
  const results = useSpotSearch(q);
  const ix = useApp((s) => s.net);
  const myPlaces = useApp((s) => s.myPlaces);
  const recent = useApp((s) => s.recent);
  const parks = useMemo(
    () =>
      ix
        ? ix.net.parks
            .map((p) => ({ p, n: ix.patternList.filter((g) => p.stops.includes(g.pattern.stops[0])).length }))
            .sort((a, b) => b.n - a.n)
            .slice(0, 6)
            .map(({ p }) => ({ name: p.name, lat: p.lat, lon: p.lon, kind: "park" as const }))
        : [],
    [ix],
  );
  const mine: Spot[] = [...myPlaces].sort((a, b) => "hwf".indexOf(a.kind[0]) - "hwf".indexOf(b.kind[0])).map((p) => ({ ...p }));
  const label = (s: Spot) => (s.kind === "home" ? t("places.home") : s.kind === "work" ? t("places.work") : s.name);
  const asSpot = (r: SavedPlace): Spot => ({ ...r, kind: "recent" });

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-bg">
      <div className="mx-auto max-w-lg px-4 pt-[max(env(safe-area-inset-top),10px)] pb-10">
        <header className="flex h-12 items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.back")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-card"
          >
            <IconBack size={20} />
          </button>
          <h1 className="headline truncate">{title}</h1>
        </header>
        <label className="mt-2 flex h-14 items-center gap-3 rounded-2xl bg-card px-4 focus-within:ring-2 focus-within:ring-brand">
          <IconSearch size={22} className="shrink-0 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("go.search")}
            aria-label={t("go.search")}
            autoFocus
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-faint"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="Clear"
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted"
            >
              <IconClose size={18} />
            </button>
          )}
        </label>

        {q.trim().length >= 2 ? (
          <Group>
            {results.map((s) => (
              <Row
                key={`${s.kind}-${s.name}-${s.lat}`}
                icon={<SpotIcon kind={s.kind} size={20} />}
                title={s.name}
                onClick={() => onPick(s)}
              />
            ))}
          </Group>
        ) : (
          <>
            {(onMyLocation || mine.length > 0) && (
              <Group>
                {onMyLocation && (
                  <Row icon={<IconLocate size={20} className="text-brand" />} title={t("go.fromHere")} onClick={onMyLocation} />
                )}
                {mine.map((p) => (
                  <Row
                    key={p.name + p.kind}
                    icon={<SpotIcon kind={p.kind} size={20} />}
                    title={label(p)}
                    sub={p.kind === "fav" ? undefined : p.name}
                    onClick={() => onPick(p)}
                  />
                ))}
              </Group>
            )}
            {recent.length > 0 && (
              <Group title={t("go.recent")}>
                {recent.map((r) => (
                  <Row key={r.name} icon={<SpotIcon kind="recent" size={20} />} title={r.name} onClick={() => onPick(asSpot(r))} />
                ))}
              </Group>
            )}
            <Group title={t("go.popular")}>
              {parks.map((p) => (
                <Row key={p.name} icon={<SpotIcon kind="park" size={20} />} title={p.name} onClick={() => onPick(p)} />
              ))}
            </Group>
          </>
        )}
      </div>
    </div>
  );
}
