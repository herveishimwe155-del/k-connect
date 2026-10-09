"use client";
// The next 30 minutes at a stop as a timeline: each bus with minutes sits where it will arrive.
// LIVE buses are solid, DEMO buses dashed (as on the map). Tap a bus to open it.
import Link from "next/link";
import { useState } from "react";
import type { BoardRow } from "@/core/board.ts";
import { fmtEta } from "@/lib/format.ts";
import { useT } from "@/lib/store.ts";

const WINDOW_S = 30 * 60;

export default function ArrivalsTimeline({ rows }: { rows: BoardRow[] }) {
  const t = useT();
  const [hover, setHover] = useState<string | null>(null);
  const items = rows
    .flatMap((r) => r.arrivals.map((a) => ({ ...a, g: r.pattern })))
    .filter((a) => a.seconds <= WINDOW_S)
    .sort((a, b) => a.seconds - b.seconds);

  // stack buses that would overlap into lanes
  const lanes: number[] = [];
  const placed = items.map((a) => {
    const x = (a.seconds / WINDOW_S) * 100;
    let lane = lanes.findIndex((end) => x - end > 13);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = x;
    return { ...a, x, lane };
  });
  const laneCount = Math.max(1, lanes.length);

  if (!items.length) return <p className="text-sm text-muted">{t("stop.timelineEmpty")}</p>;

  return (
    <div>
      <div className="relative" style={{ height: laneCount * 34 + 8 }}>
        {placed.map((a) => {
          const kind = a.vehicle.kind;
          const label = `${a.g.pattern.ref} → ${a.g.pattern.to} · ${fmtEta(t, a.seconds)} · ${kind === "live" ? t("tag.live") : kind === "estimated" ? t("tag.estimated") : t("tag.demo")}`;
          return (
            <Link
              key={a.vehicle.id}
              href={`/bus/${encodeURIComponent(a.vehicle.id)}`}
              aria-label={label}
              onPointerEnter={() => setHover(a.vehicle.id)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(a.vehicle.id)}
              onBlur={() => setHover(null)}
              className="absolute flex h-7 -translate-x-1/2 items-center rounded-full px-2.5 text-xs font-extrabold shadow-sm transition-transform hover:scale-110"
              style={{
                left: `clamp(22px, ${a.x}%, calc(100% - 22px))`,
                top: a.lane * 34,
                ...(kind === "live"
                  ? { background: a.g.route.color, color: "#fff", border: "2px solid rgb(255 255 255 / 0.85)" }
                  : kind === "estimated"
                    ? { background: a.g.route.color, color: "#fff", border: "2px dashed rgb(255 255 255 / 0.85)", opacity: 0.85 }
                    : { background: "var(--glass-strong)", color: a.g.route.color, border: `2px dashed ${a.g.route.color}` }),
              }}
            >
              {a.g.pattern.ref}
              {hover === a.vehicle.id && (
                <span className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-xl glass-strong px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-text">
                  {label}
                </span>
              )}
            </Link>
          );
        })}
      </div>
      <div className="relative h-5 border-t border-line">
        {[0, 10, 20, 30].map((m) => (
          <span
            key={m}
            className="absolute top-1 -translate-x-1/2 text-[11px] whitespace-nowrap text-faint tabular first:translate-x-0 last:-translate-x-full"
            style={{ left: `${(m / 30) * 100}%` }}
          >
            {m === 0 ? t("forecast.now") : `${m} min`}
          </span>
        ))}
      </div>
    </div>
  );
}
