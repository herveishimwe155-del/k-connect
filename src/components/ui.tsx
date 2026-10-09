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
    <span className="inline-flex items-center gap-1.5 rounded-full bg-live-soft px-2 py-0.5 text-[11px] font-bold tracking-wide text-live">
      <span className="live-dot" />
      {t("tag.live")}
    </span>
  );
}

export function DemoTag({ title }: { title?: string }) {
  const t = useT();
  return (
    <span title={title ?? t("tag.demoExplain")} className="inline-flex items-center rounded-full border border-dashed border-demo/60 bg-demo-soft px-2 py-0.5 text-[11px] font-bold tracking-wide text-demo">
      {t("tag.demo")}
    </span>
  );
}

/** A real bus a bus park agent saw leave; its position comes from the usual speed. */
export function EstimatedTag() {
  const t = useT();
  return (
    <span title={t("tag.estimatedExplain")} className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-[11px] font-bold tracking-wide text-brand">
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
    <div className="mt-6 mb-2.5 flex items-center justify-between px-1">
      <h3 className="text-[12px] font-bold tracking-[0.12em] text-muted uppercase">{children}</h3>
      {right}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl border border-card-line bg-card ${className}`}>{children}</div>;
}

export function RowLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link href={href} className={`flex min-h-14 items-center gap-3 px-3.5 py-2.5 transition-colors hover:bg-card-hover active:bg-card-hover ${className}`}>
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
