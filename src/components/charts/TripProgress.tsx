"use client";
// A bus's trip as a progress bar: where it started, where it is now, where it ends.
import type { PatternGeo } from "@/core/types.ts";

/** A bus that stops early (its driver said so) passes `to` and `endDist`: the bar ends at that stop. */
export default function TripProgress({
  g,
  along,
  live,
  label,
  to,
  endDist,
}: {
  g: PatternGeo;
  along: number;
  live: boolean;
  label?: string;
  to?: string;
  endDist?: number;
}) {
  const p = g.pattern;
  const total = endDist ?? p.length;
  const pct = Math.max(0, Math.min(100, (along / total) * 100));
  const color = g.route.color;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-semibold">{p.from}</span>
        <span className="text-2xl font-semibold tracking-[-0.03em] tabular">{Math.round(pct)}%</span>
        <span className="min-w-0 truncate text-right font-semibold">{to ?? p.to}</span>
      </div>
      <div className="relative mt-3 h-3 rounded-full bg-card">
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: color, opacity: live ? 1 : 0.6 }} />
        {/* stops along the way */}
        {p.dists.map((d, k) =>
          d > total + 1 ? null : (
            <span
              key={k}
              className="absolute top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{ left: `${(d / total) * 100}%`, background: d <= along ? "rgb(255 255 255 / 0.85)" : "var(--faint)" }}
            />
          ),
        )}
        <span
          className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-md"
          style={{ left: `${pct}%`, background: color, ...(live ? {} : { borderStyle: "dashed" }) }}
          aria-hidden
        />
      </div>
      {label && <p className="mt-2 text-sm text-muted">{label}</p>}
    </div>
  );
}
