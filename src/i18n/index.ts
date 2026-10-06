import en, { type MessageKey, type Messages } from "./en.ts";
import fr from "./fr.ts";
import rw from "./rw.ts";
import sw from "./sw.ts";

export const LOCALES = ["en", "rw", "fr", "sw"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", rw: "Kinyarwanda", fr: "Français", sw: "Kiswahili" };
export const DICTS: Record<Locale, Messages> = { en, rw, fr, sw };
export type { MessageKey };

export type TFn = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function translator(locale: Locale): TFn {
  const dict = DICTS[locale] ?? en;
  return (key, vars) => {
    let s: string = dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

export function detectLocale(): Locale {
  if (typeof navigator === "undefined") return "en";
  for (const lang of navigator.languages ?? [navigator.language]) {
    const base = lang.toLowerCase().split("-")[0];
    if (base === "rw" || base === "kin") return "rw";
    if ((LOCALES as readonly string[]).includes(base)) return base as Locale;
  }
  return "en";
}
