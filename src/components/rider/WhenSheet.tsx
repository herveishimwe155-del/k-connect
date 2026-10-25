"use client";
// When: leave now, leave at a time, or arrive by a time — today or any day in the next week. A compact
// button in the trip header; tapping it opens a panel from the bottom of the screen.
import { useState } from "react";
import { useLocale, useT } from "@/lib/store.ts";
import { kigaliDay, kigaliHM, kigaliTime } from "@/lib/tickets.ts";
import { dayLabel } from "../BookSeat.tsx";
import { IconChevron, IconClock } from "../icons.tsx";
import { Segmented } from "../ui.tsx";

export type WhenMode = "now" | "leave" | "arrive";

export function whenLabel(t: ReturnType<typeof useT>, locale: string, at: number | null, mode: WhenMode, now: number): string {
  if (!at || mode === "now") return t("when.now");
  const v = { day: dayLabel(t, locale, kigaliDay(at), now), time: kigaliHM(at) };
  return mode === "arrive" ? t("when.pillArrive", v) : t("when.pillLeave", v);
}

export default function WhenSheet({
  at,
  mode,
  now,
  onChange,
}: {
  at: number | null;
  mode: WhenMode;
  now: number;
  onChange: (at: number | null, mode: WhenMode) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [m, setM] = useState<WhenMode>(mode);
  const [day, setDay] = useState(() => kigaliDay(at ?? now));
  const [hm, setHm] = useState(() => (at ? kigaliHM(at) : kigaliHM(now + 3600000).slice(0, 3) + "00"));
  const days = Array.from({ length: 7 }, (_, i) => kigaliDay(now + i * 86400000));

  const show = () => {
    setM(at ? mode : "leave");
    setDay(kigaliDay(at ?? now));
    setHm(at ? kigaliHM(at) : kigaliHM(now + 3600000).slice(0, 3) + "00");
    setOpen(true);
  };
  const done = () => {
    setOpen(false);
    if (m === "now") onChange(null, "now");
    else onChange(kigaliTime(day, hm), m);
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        className={`press inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold ${at ? "bg-brand text-brand-ink" : "bg-card"}`}
      >
        <IconClock size={18} />
        {whenLabel(t, locale, at, mode, now)}
        <IconChevron size={14} className="rotate-90 opacity-60" />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("when.title")}
            className="rise w-full max-w-lg rounded-t-[28px] bg-surface px-4 pt-3 pb-[max(env(safe-area-inset-bottom),20px)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-[5px] w-9 rounded-full bg-faint/45" />
            <h2 className="mb-3 px-1 text-xl font-semibold tracking-tight">{t("when.title")}</h2>
            <Segmented<WhenMode>
              label={t("when.title")}
              value={m}
              onChange={setM}
              options={[
                { v: "now", label: t("when.now") },
                { v: "leave", label: t("when.leaveAt") },
                { v: "arrive", label: t("when.arriveBy") },
              ]}
            />
            {m !== "now" && (
              <>
                <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4">
                  {days.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDay(d)}
                      aria-pressed={d === day}
                      className={`h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${d === day ? "bg-text text-bg" : "bg-card"}`}
                    >
                      {dayLabel(t, locale, d, now)}
                    </button>
                  ))}
                </div>
                <label className="mt-3 flex h-14 items-center gap-3 rounded-2xl bg-card px-4">
                  <IconClock size={20} className="text-muted" />
                  <span className="text-[15px] text-muted">{m === "arrive" ? t("when.arriveBy") : t("when.leaveAt")}</span>
                  <input
                    type="time"
                    value={hm}
                    min="05:00"
                    max="23:00"
                    step={300}
                    onChange={(e) => e.target.value && setHm(e.target.value)}
                    className="ml-auto bg-transparent text-xl font-semibold tabular outline-none"
                  />
                </label>
              </>
            )}
            <button
              type="button"
              onClick={done}
              className="press mt-4 h-14 w-full rounded-2xl bg-brand text-lg font-semibold text-brand-ink"
            >
              {t("when.done")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
