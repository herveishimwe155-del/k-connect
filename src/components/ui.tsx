"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import type { RouteInfo } from "@/core/types.ts";
import type { Crowding, Vehicle } from "@/core/vehicles.ts";
import { fmtEta } from "@/lib/format.ts";
import { useT } from "@/lib/store.ts";
import { IconUsers } from "./icons.tsx";

export function RouteChip({ route, size = "md" }: { route: Pick<RouteInfo, "ref" | "color" | "altCode">; size?: "sm" | "md" | "lg" }) {
  const cls = size === "lg" ? "h-9 min-w-12 px-2.5 text-lg" : size === "sm" ? "h-6 min-w-9 px-1.5 text-xs" : "h-7 min-w-10 px-2 text-sm";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-lg font-extrabold text-white tabular ${cls}`}
      style={{ background: route.color }}
      title={route.altCode ? `${route.ref} · ${route.altCode}` : route.ref}
    >
      {route.ref}
      {route.altCode && <span className="ml-1 rounded bg-white/25 px-1 text-[0.7em] font-bold">{route.altCode}</span>}
    </span>
  );
}

export function LiveTag() {
  const t = useT();
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-live-soft px-2 py-0.5 text-[11px] font-bold tracking-[0.02em] text-live">
      <span className="live-dot" />
      {t("tag.live")}
    </span>
  );
}

export function DemoTag({ title }: { title?: string }) {
  const t = useT();
  return (
    <span title={title ?? t("tag.demoExplain")} className="inline-flex items-center rounded-full border border-dashed border-demo/60 bg-demo-soft px-2 py-0.5 text-[11px] font-bold tracking-[0.02em] text-demo">
      {t("tag.demo")}
    </span>
  );
}

/** A real bus a bus park agent saw leave; its position comes from the usual speed. */
export function EstimatedTag() {
  const t = useT();
  return (
    <span title={t("tag.estimatedExplain")} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold tracking-[0.02em] text-brand">
      ≈ {t("tag.estimated")}
    </span>
  );
}

export function KindTag({ v }: { v: Pick<Vehicle, "kind"> }) {
  return v.kind === "live" ? <LiveTag /> : v.kind === "estimated" ? <EstimatedTag /> : <DemoTag />;
}

/** Text colour for a bus kind: green LIVE, blue ESTIMATED, amber DEMO. */
export const kindText = (k: Vehicle["kind"]) => (k === "live" ? "text-live" : k === "estimated" ? "text-brand" : "text-demo");

export function CrowdBadge({ c }: { c?: Crowding | null }) {
  const t = useT();
  if (!c) return null;
  const color = c === "full" ? "text-danger" : c === "some" ? "text-demo" : "text-live";
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${color}`}>
      <IconUsers size={14} />
      {t(`crowd.${c}`)}
    </span>
  );
}

/** Big minutes number, e.g. "4 min", coloured by live/demo. */
export function Minutes({ seconds, kind }: { seconds: number; kind: Vehicle["kind"] }) {
  const t = useT();
  return (
    <span className={`text-lg font-extrabold tabular leading-none ${kindText(kind)}`}>
      {kind === "estimated" ? "~" : ""}
      {fmtEta(t, seconds)}
    </span>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mt-6 mb-2 flex items-center justify-between px-1">
      <h3 className="footnote font-semibold text-muted">{children}</h3>
      {right}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl bg-card ${className}`}>{children}</div>;
}

export function RowLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={`flex min-h-14 items-center gap-3 px-3.5 py-2.5 transition-colors duration-150 hover:bg-card-hover active:bg-card-hover active:duration-0 ${className}`}>
      {children}
    </Link>
  );
}

export function Muted({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-sm text-muted ${className}`}>{children}</p>;
}

export function Pill({ children, onClick, active, href }: { children: ReactNode; onClick?: () => void; active?: boolean; href?: string }) {
  const cls = `inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-semibold transition-colors ${
    active ? "border-brand bg-brand text-brand-ink" : "border-card-line bg-card text-text hover:bg-card-hover"
  }`;
  return href ? (
    <Link href={href} className={cls}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {children}
    </button>
  );
}

/** A row of choices where exactly one is picked (like iOS's segmented control). */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1 rounded-xl bg-card p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={`h-9 rounded-[9px] px-2 text-sm font-semibold transition-colors ${value === o.v ? "bg-surface text-text shadow-[0_1px_3px_rgb(0_0_0/0.15)]" : "text-muted hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** An on/off switch. */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200 active:scale-100 ${on ? "bg-live" : "bg-card-hover"}`}
    >
      <span
        className="absolute top-[2px] left-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.25)] transition-transform duration-300 ease-[var(--ease-out)]"
        style={{ transform: on ? "translateX(20px)" : "none" }}
      />
    </button>
  );
}
