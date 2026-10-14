import { hhmm, kigaliSeconds } from "@/core/service.ts";
import type { TFn } from "@/i18n/index.ts";

/** "4 min" / "Due" for an arrival in seconds. */
export function fmtEta(t: TFn, seconds: number): string {
  const m = Math.floor(seconds / 60);
  return m < 1 ? t("common.due") : t("common.min", { n: m });
}

/** "12 s" / "3 min" for an age in ms. */
export function fmtAge(t: TFn, ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? t("common.seconds", { n: s }) : t("common.min", { n: Math.round(s / 60) });
}

export function fmtDistance(t: TFn, m: number): string {
  return m < 1000 ? t("common.mAway", { n: Math.round(m / 10) * 10 }) : t("common.kmAway", { n: (m / 1000).toFixed(1) });
}

/** Kigali clock time "17:05" for an epoch-ms time. */
export const fmtClock = (ms: number) => hhmm(kigaliSeconds(ms));

/** "237–554 RWF, by distance": the shortest ride to the whole route (RURA's distance-based fares). */
export function fmtFareRange(t: TFn, range: { min: number; max: number } | null): string {
  if (!range) return t("common.fareUnknown");
  return t("fare.range", { min: range.min.toLocaleString("en-US"), max: range.max.toLocaleString("en-US") });
}

export function fmtFare(t: TFn, fare: number | null): string {
  return fare == null ? t("common.fareUnknown") : t("common.fareValue", { n: fare.toLocaleString("en-US") });
}
