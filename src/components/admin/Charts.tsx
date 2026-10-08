"use client";
// Small, dependency-free charts for the control centre. One series per chart (no legend: the
// panel title names it), thin marks in the chart blue, hairline grid, hover/focus tooltips,
// and a table view so no value depends on hovering.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { fmtInt } from "./shared.tsx";

function niceMax(v: number): number {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", opts);

/** Width of an element in CSS pixels, so charts draw at their real size (text never shrinks). */
function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Columns for the last 30 days. */
export function DailyColumns({ data, label }: { data: { day: string; value: number }[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const tableId = useId();
  const [box, W] = useWidth<HTMLDivElement>(640);
  const H = 190;
  const pad = { l: 36, r: 8, t: 14, b: 24 };
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const slot = (W - pad.l - pad.r) / data.length;
  const bw = Math.min(24, slot - 2);
  const y = (v: number) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ticks = [0, max / 2, max];
  const last = data.length - 1;
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const h = hover != null ? data[hover] : null;

  return (
    <div>
      <div className="relative w-full min-w-0" ref={box}>
        <svg viewBox={`0 0 ${W} ${H}`} height={H} className="block w-full" role="img" aria-label={`${label}, last 30 days`} onPointerLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
              <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--faint)" className="tabular">
                {fmtInt(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = pad.l + i * slot + (slot - bw) / 2;
            const top = y(d.value);
            const bh = Math.max(0, y(0) - top);
            const r = Math.min(4, bw / 2, bh);
            return (
              <g key={d.day}>
                {bh > 0 && (
                  <path
                    d={`M${x},${y(0)} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y(0)} Z`}
                    fill="var(--chart)"
                    opacity={hover == null || hover === i ? 1 : 0.55}
                  />
                )}
                {/* hit area: the whole column slot, taller than the bar */}
                <rect
                  x={pad.l + i * slot}
                  y={pad.t}
                  width={slot}
                  height={H - pad.t - pad.b}
                  fill="transparent"
                  tabIndex={0}
                  aria-label={`${dayLabel(d.day, { day: "numeric", month: "short" })}: ${d.value}`}
                  onPointerEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                />
                {(i === last || (i === peak && d.value > 0 && peak !== last)) && bh >= 0 && (
                  <text x={x + bw / 2} y={top - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--text)" className="tabular">
                    {fmtInt(d.value)}
                  </text>
                )}
              </g>
            );
          })}
          {[0, Math.floor(last / 2), last].map((i) => (
            <text key={i} x={pad.l + i * slot + slot / 2} y={H - 6} textAnchor={i === 0 ? "start" : i === last ? "end" : "middle"} fontSize="11" fill="var(--faint)">
              {i === last ? "Today" : dayLabel(data[i].day, { day: "numeric", month: "short" })}
            </text>
          ))}
        </svg>
        {h && hover != null && (
          <div
            className="pointer-events-none absolute top-0 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs shadow-sheet"
            style={{ left: `${((pad.l + hover * slot + slot / 2) / W) * 100}%`, transform: `translateX(${hover > data.length * 0.7 ? "-100%" : hover < data.length * 0.3 ? "0" : "-50%"})` }}
          >
            <div className="text-sm font-extrabold tabular">{fmtInt(h.value)}</div>
            <div className="text-muted">{dayLabel(h.day, { weekday: "short", day: "numeric", month: "short" })}</div>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted select-none" aria-controls={tableId}>
          Show as a table
        </summary>
        <table id={tableId} className="mt-2 w-full max-w-sm text-left">
          <thead>
            <tr className="text-faint">
              <th className="py-1 font-semibold">Day</th>
              <th className="py-1 text-right font-semibold">{label}</th>
            </tr>
          </thead>
          <tbody className="tabular">
            {[...data].reverse().map((d) => (
              <tr key={d.day} className="border-t border-line">
                <td className="py-1">{dayLabel(d.day, { weekday: "short", day: "numeric", month: "short" })}</td>
                <td className="py-1 text-right">{fmtInt(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** A ranked list with a thin bar per row (value at the tip). */
export function RankedBars({ rows, empty }: { rows: { key: string; label: ReactNode; value: number }[]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <ol className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="shrink-0 font-bold tabular">{fmtInt(r.value)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-surface-2">
            <div className="h-2 rounded-full bg-chart" style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
