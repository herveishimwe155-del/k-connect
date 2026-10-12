"use client";
// Problems riders reported from stop, bus, bus park and route pages (anonymous).
import { useState } from "react";
import { useApp } from "@/lib/store.ts";
import { RouteChip } from "../ui.tsx";
import { Panel, ago, btnGhost } from "./shared.tsx";

export interface Report {
  id: number;
  at: string;
  kind: string;
  stop: string | null;
  park: string | null;
  pattern: string | null;
  bus: string | null;
  note: string | null;
  locale: string | null;
  done: boolean;
}

export const REPORT_LABEL: Record<string, string> = {
  no_show: "Bus didn't come",
  late: "Bus very late",
  minutes_wrong: "Minutes were wrong",
  stop_wrong: "Stop name or place wrong",
  bus_wrong: "Wrong route or direction",
  full: "Bus full",
  board_wrong: "Bus park board wrong",
  other: "Something else",
};

export default function ReportsPanel({ reports, onAction }: { reports: Report[] | null; onAction: (action: "done" | "delete", args: Record<string, unknown>) => Promise<void> }) {
  const ix = useApp((s) => s.net);
  const [show, setShow] = useState<"open" | "all">("open");
  if (!reports) return <p className="text-muted">Loading…</p>;
  const open = reports.filter((r) => !r.done);
  const list = show === "open" ? open : reports;
  const byKind = Object.entries(
    open.reduce<Record<string, number>>((m, r) => {
      m[r.kind] = (m[r.kind] ?? 0) + 1;
      return m;
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  const where = (r: Report) => {
    const g = r.pattern ? ix?.patterns.get(r.pattern) : undefined;
    const stop = r.stop ? ix?.net.stops.find((s) => s.id === r.stop) : undefined;
    const park = r.park ? ix?.net.parks.find((p) => p.id === r.park) : undefined;
    const href = r.stop ? `/stop/${r.stop}` : r.park ? `/park/${r.park}` : r.bus ? `/bus/${encodeURIComponent(r.bus)}` : g ? `/route/${g.pattern.ref}?dir=${g.pattern.id}` : null;
    return (
      <span className="flex flex-wrap items-center gap-2">
        {g && <RouteChip route={g.route} size="sm" />}
        {g && <span>→ {g.pattern.to}</span>}
        {stop && <span className="font-semibold">Stop: {stop.name}</span>}
        {park && <span className="font-semibold">Bus park: {park.name}</span>}
        {r.bus && <span className="text-muted">bus {r.bus.replace(/^(live|dep|demo)-/, "")}</span>}
        {href && (
          <a href={href} target="_blank" rel="noreferrer" className="text-brand underline">
            open
          </a>
        )}
      </span>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title={`Rider reports (${open.length} to look at)`}
        sub="Problems riders reported from stop, bus, bus park and route pages. No names or phone numbers are collected."
        right={
          <div className="flex gap-1 rounded-xl bg-card p-1">
            {(["open", "all"] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setShow(v)}
                className={`h-8 rounded-[9px] px-3 text-sm font-semibold ${show === v ? "bg-surface shadow-[0_1px_3px_rgb(0_0_0/0.15)]" : "text-muted"}`}
              >
                {v === "open" ? "To look at" : "All"}
              </button>
            ))}
          </div>
        }
      >
        {byKind.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-2">
            {byKind.map(([k, n]) => (
              <span key={k} className="rounded-full bg-card px-3 py-1 text-sm font-semibold">
                {REPORT_LABEL[k] ?? k} <span className="text-muted tabular">· {n}</span>
              </span>
            ))}
          </div>
        )}
        {list.length === 0 ? (
          <p className="text-sm text-muted">{show === "open" ? "Nothing to look at. Riders' reports will appear here." : "No reports yet."}</p>
        ) : (
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className={`flex flex-col gap-2 py-3 sm:flex-row sm:items-start ${r.done ? "opacity-60" : ""}`}>
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-semibold">
                    {REPORT_LABEL[r.kind] ?? r.kind}
                    <span className="ml-2 font-normal text-muted">
                      {ago(r.at)}
                      {r.locale ? ` · ${r.locale}` : ""}
                    </span>
                  </p>
                  <div className="mt-1">{where(r)}</div>
                  {r.note && <p className="mt-1.5 rounded-lg bg-card px-3 py-2 whitespace-pre-wrap">{r.note}</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" className={btnGhost} onClick={() => onAction("done", { id: r.id, done: !r.done })}>
                    {r.done ? "Reopen" : "Handled"}
                  </button>
                  <button
                    type="button"
                    className={btnGhost}
                    onClick={() => {
                      if (window.confirm("Delete this report?")) onAction("delete", { id: r.id });
                    }}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
