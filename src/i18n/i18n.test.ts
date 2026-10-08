import { describe, expect, it } from "vitest";
import en from "./en.ts";
import { DICTS, LOCALES, translator } from "./index.ts";
import siteEn from "../site/i18n/en.ts";
import siteFr from "../site/i18n/fr.ts";
import siteRw from "../site/i18n/rw.ts";
import siteSw from "../site/i18n/sw.ts";

describe("translations", () => {
  it("every language has every phrase, and none are empty", () => {
    const keys = Object.keys(en).sort();
    for (const l of LOCALES) {
      expect(Object.keys(DICTS[l]).sort(), l).toEqual(keys);
      for (const [k, v] of Object.entries(DICTS[l])) expect(v.trim().length, `${l} ${k}`).toBeGreaterThan(0);
    }
  });

  it("keeps the same {placeholders} in every language", () => {
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const l of LOCALES) for (const k of Object.keys(en) as (keyof typeof en)[]) expect(ph(DICTS[l][k]), `${l} ${k}`).toEqual(ph(en[k]));
  });

  it("the website has every phrase in every language, with the same {placeholders}", () => {
    const site = { en: siteEn, rw: siteRw, fr: siteFr, sw: siteSw } as const;
    const keys = Object.keys(siteEn).sort();
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    for (const [l, dict] of Object.entries(site)) {
      expect(Object.keys(dict).sort(), l).toEqual(keys);
      for (const k of keys as (keyof typeof siteEn)[]) {
        expect(dict[k].trim().length, `${l} ${k}`).toBeGreaterThan(0);
        expect(ph(dict[k]), `${l} ${k}`).toEqual(ph(siteEn[k]));
      }
    }
  });

  it("fills placeholders", () => {
    expect(translator("en")("common.min", { n: 4 })).toBe("4 min");
    expect(translator("rw")("common.every", { n: 10 })).toBe("buri minota ~10");
  });
});
