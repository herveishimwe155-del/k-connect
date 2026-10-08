"use client";
// Hour-by-hour "service forecast": like the hourly temperatures of a weather app, but for buses on the
// road (usual timetable). A soft curve runs through the hours; the current hour is lifted.
import { useEffect, useRef, useState } from "react";
import type { HourPoint } from "@/lib/service-forecast.ts";
import { useT } from "@/lib/store.ts";

const COL = 68;

export default function ForecastStrip({ points, nowHour, className = "" }: { points: HourPoint[]; nowHour: number; className?: string }) {
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.buses));
  const W = points.length * COL;
  const H = 46;
  const y = (v: number) => H - 6 - (v / max) * (H - 14);
  // smooth curve through the hour centres
  const pts = points.map((p, i) => [i * COL + COL / 2, y(p.buses)] as const);
  const d = pts.reduce((acc, [x, yy], i) => {
    if (i === 0) return `M${x},${yy}`;
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    return `${acc} C${cx},${py} ${cx},${yy} ${x},${yy}`;
  }, "");
  const nowIdx = points.findIndex((p) => p.hour === nowHour);

  // keep "now" in view
  useEffect(() => {
    const el = scroller.current;
    if (el && nowIdx >= 0) el.scrollTo({ left: Math.max(0, nowIdx * COL - el.clientWidth / 2 + COL / 2), behavior: "smooth" });
  }, [nowIdx]);

  return (
    <div className={`relative ${className}`}>
      <div
        ref={scroller}
        className="no-scrollbar overflow-x-auto"
        style={{ maskImage: "linear-gradient(90deg, transparent, #000 28px, #000 calc(100% - 28px), transparent)" }}
        onPointerLeave={() => setHover(null)}
      >
        <div className="relative" style={{ width: W }}>
          <ol className="flex">
            {points.map((p, i) => {
              const isNow = i === nowIdx;
              const past = nowIdx >= 0 && i < nowIdx;
              return (
                <li key={p.hour} style={{ width: COL }} className="shrink-0">
                  <button
                    type="button"
                    onPointerEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    aria-label={`${String(p.hour).padStart(2, "0")}:00 · ${t("forecast.buses", { n: p.buses })}`}
                    className={`mx-1 flex w-[60px] flex-col items-center rounded-2xl py-2 transition ${
                      isNow ? "bg-brand text-brand-ink shadow-glass" : hover === i ? "bg-card-hover" : ""
                    } ${past && !isNow ? "opacity-55" : ""}`}
                  >
                    <span className={`text-[11px] font-semibold ${isNow ? "" : "text-muted"}`}>{isNow ? t("forecast.now") : `${String(p.hour).padStart(2, "0")}h`}</span>
                    <span className="mt-0.5 text-2xl font-light tracking-tight tabular">{p.buses}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <svg width={W} height={H} className="pointer-events-none mt-1 block" aria-hidden>
            <path d={d} fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
            {nowIdx >= 0 && <circle cx={pts[nowIdx][0]} cy={pts[nowIdx][1]} r="5" fill="var(--brand)" stroke="var(--surface)" strokeWidth="2" />}
            {hover != null && hover !== nowIdx && <circle cx={pts[hover][0]} cy={pts[hover][1]} r="4.5" fill="currentColor" stroke="var(--surface)" strokeWidth="2" />}
          </svg>
        </div>
      </div>
    </div>
  );
}
