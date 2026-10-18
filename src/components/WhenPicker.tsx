"use client";
// Leave now, or plan for later today or another day in the next week at a chosen time.
import { useLocale, useT } from "@/lib/store.ts";
import { kigaliDay, kigaliHM, kigaliTime } from "@/lib/tickets.ts";
import { dayLabel } from "./BookSeat.tsx";
import { IconClock } from "./icons.tsx";

/** Leave now, or later today / another day at a chosen time (from the usual timetable). */
export default function WhenPicker({ at, now, onChange }: { at: number | null; now: number; onChange: (at: number | null) => void }) {
  const t = useT();
  const locale = useLocale();
  const days = Array.from({ length: 7 }, (_, i) => kigaliDay(now + i * 86400000));
  const day = at ? kigaliDay(at) : null;
  const hm = at ? kigaliHM(at) : "07:00";
  const pick = (d: string, time: string) => onChange(kigaliTime(d, time));
  return (
    <div className="mt-3">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={!at}
          className={`h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${!at ? "bg-text text-bg" : "bg-card"}`}
        >
          {t("when.now")}
        </button>
        {days.map((d, i) => (
          <button
            key={d}
            type="button"
            onClick={() => pick(d, i === 0 && !at ? kigaliHM(now + 3600000).slice(0, 3) + "00" : hm)}
            aria-pressed={day === d}
            className={`h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold ${day === d ? "bg-text text-bg" : "bg-card"}`}
          >
            {dayLabel(t, locale, d, now)}
          </button>
        ))}
      </div>
      {at && day && (
        <label className="mt-2 flex h-12 items-center gap-3 rounded-2xl bg-card px-4">
          <IconClock size={20} className="text-muted" />
          <span className="text-[15px] text-muted">{t("when.leaveAt")}</span>
          <input
            type="time"
            value={hm}
            min="05:00"
            max="22:30"
            step={300}
            onChange={(e) => e.target.value && pick(day, e.target.value)}
            className="ml-auto bg-transparent text-lg font-semibold tabular outline-none"
          />
        </label>
      )}
    </div>
  );
}

