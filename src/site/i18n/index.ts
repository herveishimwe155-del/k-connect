"use client";
import type { Locale } from "@/i18n/index.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { useApp } from "@/lib/store.ts";
import en, { type SiteKey, type SiteMessages } from "./en.ts";
import fr from "./fr.ts";
import rw from "./rw.ts";
import sw from "./sw.ts";

export const SITE_DICTS: Record<Locale, SiteMessages> = { en, rw, fr, sw };
export type { SiteKey };
export type SiteT = (key: SiteKey, vars?: Record<string, string | number>) => string;

export function siteTranslator(locale: Locale): SiteT {
  const dict = SITE_DICTS[locale] ?? en;
  return (key, vars) => {
    let s: string = dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

export { useHydrated };

/**
 * Website translations. The page is pre-rendered in English; after it loads it switches to the
 * visitor's language (the same setting as the map), without a hydration mismatch.
 */
export function useSiteT(): { t: SiteT; locale: Locale } {
  const stored = useApp((s) => s.locale);
  const locale: Locale = useHydrated() ? (stored ?? "en") : "en";
  return { t: siteTranslator(locale), locale };
}
