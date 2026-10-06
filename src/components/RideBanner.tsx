"use client";
import Link from "next/link";
import { useEffect } from "react";
import { stopRide } from "@/lib/ride.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconClose } from "./icons.tsx";
import { RouteChip } from "./ui.tsx";

/** Shown at the top while the rider shares their bus, and for sharing messages. */
export default function RideBanner() {
  const t = useT();
  const ride = useApp((s) => s.ride);
  const notice = useApp((s) => s.rideNotice);
  const ix = useApp((s) => s.net);
  const set = useApp((s) => s.set);
  const g = ride ? ix?.patterns.get(ride.patternId) : undefined;

  // messages fade away after a while (except "checking your location")
  useEffect(() => {
    if (!notice || notice.key === "ride.locating") return;
    const id = setTimeout(() => set({ rideNotice: null }), 9000);
    return () => clearTimeout(id);
  }, [notice, set]);

  return (
    <>
      {ride && g && (
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-live/40 bg-live-soft px-3 py-2 shadow-sheet">
          <span className="live-dot shrink-0" />
          <Link
            href={`/bus/${ride.tripId}`}
            aria-label={t("ride.sharing", { ref: g.pattern.ref, to: g.pattern.to })}
            className="flex min-w-0 flex-1 items-center gap-2 text-sm font-bold text-live"
          >
            <RouteChip route={g.route} size="sm" />
            <span className="truncate">→ {g.pattern.to}</span>
          </Link>
          <button type="button" onClick={() => stopRide()} className="shrink-0 rounded-xl bg-surface px-3 py-1.5 text-sm font-bold text-danger">
            {t("ride.stop")}
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="pointer-events-auto flex items-start gap-2 rounded-2xl border border-line bg-surface px-3 py-2.5 text-sm shadow-sheet">
          <p className="flex-1">{t(notice.key, notice.vars)}</p>
          <button type="button" aria-label={t("common.close")} onClick={() => set({ rideNotice: null })} className="text-muted">
            <IconClose size={18} />
          </button>
        </div>
      )}
    </>
  );
}
