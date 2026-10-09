"use client";
import Link from "next/link";
import { LOCALES, LOCALE_NAMES } from "@/i18n/index.ts";
import { useApp, useT, type DemoMode, type MapStyle, type Theme } from "@/lib/store.ts";
import { IconClose, IconDownload } from "./icons.tsx";
import { DemoTag, EstimatedTag, LiveTag } from "./ui.tsx";

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-1 rounded-2xl bg-card p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={`h-10 rounded-xl px-2 text-sm font-semibold transition-colors ${value === o.v ? "bg-brand text-brand-ink shadow-sm" : "text-muted hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function LayersPanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { demoMode, theme, locale, mapStyle, view3d, set } = useApp();

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 backdrop-blur-[2px] md:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("layers.title")}
        onClick={(e) => e.stopPropagation()}
        className="glass-strong rise max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] p-5 pb-[max(env(safe-area-inset-bottom),20px)] md:rounded-[22px]"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{t("layers.title")}</h2>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="flex h-10 w-10 items-center justify-center rounded-full bg-card">
            <IconClose />
          </button>
        </div>

        <h3 className="mb-2 text-sm font-bold text-muted">{t("layers.mapStyle")}</h3>
        <Segmented<MapStyle>
          value={mapStyle}
          onChange={(v) => set({ mapStyle: v, lookChosen: true })}
          options={[
            { v: "map", label: t("style.map") },
            { v: "satellite", label: t("style.satellite") },
          ]}
        />

        <h3 className="mt-5 mb-2 text-sm font-bold text-muted">{t("layers.view")}</h3>
        <Segmented<"2d" | "3d">
          value={view3d ? "3d" : "2d"}
          onChange={(v) => set({ view3d: v === "3d", lookChosen: true })}
          options={[
            { v: "2d", label: "2D" },
            { v: "3d", label: "3D" },
          ]}
        />
        <p className="mt-2 text-sm text-muted">{t("layers.view3dExplain")}</p>

        <h3 className="mt-5 mb-2 text-sm font-bold text-muted">{t("layers.goto")}</h3>
        <div className="grid grid-cols-2 gap-2">
          {(["kigali", "rwanda"] as const).map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => {
                set({ cameraGoto: { target, seq: Date.now() } });
                onClose();
              }}
              className="h-11 rounded-xl border border-line text-sm font-semibold hover:bg-card-hover"
            >
              {t(target === "kigali" ? "goto.kigali" : "goto.rwanda")}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-faint">{t("layers.dataNote")}</p>

        <h3 className="mt-5 mb-2 text-sm font-bold text-muted">{t("settings.language")}</h3>
        <div className="grid grid-cols-2 gap-2">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              onClick={() => set({ locale: l })}
              aria-pressed={locale === l}
              className={`h-11 rounded-xl border text-sm font-semibold ${locale === l ? "border-brand bg-brand-soft text-brand" : "border-line"}`}
            >
              {LOCALE_NAMES[l]}
            </button>
          ))}
        </div>

        <h3 className="mt-5 mb-2 flex items-center gap-2 text-sm font-bold text-muted">
          {t("layers.demo")} <DemoTag />
        </h3>
        <Segmented<DemoMode>
          value={demoMode}
          onChange={(v) => set({ demoMode: v, demoModeChosen: true })}
          options={[
            { v: "off", label: t("demo.off") },
            { v: "map", label: t("demo.map") },
            { v: "showcase", label: t("demo.showcase") },
          ]}
        />
        <p className="mt-2 text-sm text-muted">{t("demo.explain")}</p>

        <h3 className="mt-5 mb-2 text-sm font-bold text-muted">{t("settings.theme")}</h3>
        <Segmented<Theme>
          value={theme}
          onChange={(v) => set({ theme: v, themeChosen: v !== "auto" })}
          options={[
            { v: "auto", label: t("theme.auto") },
            { v: "light", label: t("theme.light") },
            { v: "dark", label: t("theme.dark") },
          ]}
        />

        <div className="mt-6 rounded-2xl bg-card p-4">
          <h3 className="mb-2 font-bold">{t("home.howItWorks")}</h3>
          <div className="mb-2 flex gap-2">
            <LiveTag />
            <EstimatedTag />
            <DemoTag />
          </div>
          <p className="text-sm leading-relaxed text-muted">{t("home.howItWorksBody")}</p>
        </div>

        <div className="mt-4 flex flex-col gap-2 text-sm text-muted">
          <Link href="/" className="font-semibold text-brand underline">
            {t("about.site")}
          </Link>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
            {t("about.data")}
          </a>
          <a href="/gtfs/k-connect-gtfs.zip" className="inline-flex items-center gap-1.5 underline" download>
            <IconDownload size={16} /> {t("about.gtfs")}
          </a>
        </div>
      </div>
    </div>
  );
}
