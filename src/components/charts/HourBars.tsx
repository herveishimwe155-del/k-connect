"use client";
// Columns for each hour of the service day (05–22h), the current hour in the accent colour.
import { useState } from "react";
import type { HourPoint } from "@/lib/service-forecast.ts";

export default function HourBars({ points, nowHour, unit }: { points: HourPoint[]; nowHour: number; unit: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.buses));
  const h = hover != null ? points[hover] : null;
  return (
    <div className="relative">
      <div className="flex h-24 items-end gap-[3px]" onPointerLeave={() => setHover(null)}>
        {points.map((p, i) => {
          const isNow = p.hour === nowHour;
          return (
            <button
              key={p.hour}
              type="button"
              aria-label={`${String(p.hour).padStart(2, "0")}:00 · ${unit(p.buses)}`}
              onPointerEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <span
                className={`block w-full rounded-t-[4px] transition-opacity ${isNow ? "bg-brand" : "bg-chart"}`}
                style={{ height: `${Math.max(3, (p.buses / max) * 100)}%`, opacity: hover == null || hover === i ? (isNow ? 1 : 0.7) : 0.35 }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-faint tabular">
        <span>05h</span>
        <span>12h</span>
        <span>22h</span>
      </div>
      {h && (
        <div className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full rounded-xl glass-strong px-2.5 py-1.5 text-xs whitespace-nowrap">
          <span className="font-bold tabular">{unit(h.buses)}</span> <span className="text-muted">· {String(h.hour).padStart(2, "0")}:00</span>
        </div>
      )}
    </div>
  );
}
