"use client";
// What the bus park agent reports for a park: buses waiting per route, when the next leaves,
// and the buses that left in the last hour. Refreshed every 20 s while the page is visible.
// Times are shifted onto this phone's clock (phones are sometimes minutes off).
import { useEffect, useState } from "react";
import type { Crowding } from "@/core/vehicles.ts";
import { rpc } from "./api.ts";

export interface ParkReport {
  board: { pattern: string; waiting: number; nextAt: number | null; updated: number }[];
  left: { pattern: string; plate: string | null; at: number; crowding: Crowding | null }[];
}
interface Raw {
  ok: boolean;
  t: number;
  board: { pattern: string; waiting: number; nextAt: string | null; updated: string }[];
  left: { pattern: string; plate: string | null; at: string; crowding: Crowding | null }[];
}

export function useParkReport(parkId: string): ParkReport | null {
  const [report, setReport] = useState<ParkReport | null>(null);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      if (!document.hidden) {
        try {
          const r = await rpc<Raw>("kc_park_board", { p_park: parkId });
          const skew = Date.now() - (r.t ?? Date.now());
          const ms = (iso: string) => new Date(iso).getTime() + skew;
          if (!stop && r.ok)
            setReport({
              board: r.board.map((b) => ({ ...b, nextAt: b.nextAt ? ms(b.nextAt) : null, updated: ms(b.updated) })),
              left: r.left.map((d) => ({ ...d, at: ms(d.at) })),
            });
        } catch {}
      }
      if (!stop) timer = setTimeout(load, 20000);
    };
    load();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [parkId]);
  return report;
}
