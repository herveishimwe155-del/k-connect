"use client";
// Quick map choices (look, 2D/3D, where to jump, demo buses). Everything else lives in Settings.
import Link from "next/link";
import { useApp, useT, type DemoMode, type MapStyle } from "@/lib/store.ts";
import { IconChevron, IconClose, IconExpand, IconSettings } from "./icons.tsx";
import { DemoTag, Segmented } from "./ui.tsx";

export default function LayersPanel({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { demoMode, mapStyle, view3d, set } = useApp();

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
          <h2 className="title-2">{t("layers.title")}</h2>
          <button type="button" onClick={onClose} aria-label={t("common.close")} className="flex h-9 w-9 items-center justify-center rounded-full bg-card">
            <IconClose size={18} />
          </button>
        </div>

        <h3 className="footnote mb-2 font-semibold text-muted">{t("layers.mapStyle")}</h3>
        <Segmented<MapStyle>
          label={t("layers.mapStyle")}
          value={mapStyle}
          onChange={(v) => set({ mapStyle: v, lookChosen: true })}
          options={[
            { v: "map", label: t("style.map") },
            { v: "satellite", label: t("style.satellite") },
          ]}
        />

        <h3 className="footnote mt-5 mb-2 font-semibold text-muted">{t("layers.view")}</h3>
        <Segmented<"2d" | "3d">
          label={t("layers.view")}
          value={view3d ? "3d" : "2d"}
          onChange={(v) => set({ view3d: v === "3d", lookChosen: true })}
          options={[
            { v: "2d", label: "2D" },
            { v: "3d", label: "3D" },
          ]}
        />
        <p className="footnote mt-2 text-muted">{t("layers.view3dExplain")}</p>

        <h3 className="footnote mt-5 mb-2 font-semibold text-muted">{t("layers.goto")}</h3>
        <div className="grid grid-cols-2 gap-2">
          {(["kigali", "rwanda"] as const).map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => {
                set({ cameraGoto: { target, seq: Date.now() } });
                onClose();
              }}
              className="h-10 rounded-xl bg-card text-sm font-semibold hover:bg-card-hover"
            >
              {t(target === "kigali" ? "goto.kigali" : "goto.rwanda")}
            </button>
          ))}
        </div>
        <p className="footnote mt-2 text-faint">{t("layers.dataNote")}</p>

        <h3 className="footnote mt-5 mb-2 flex items-center gap-2 font-semibold text-muted">
          {t("layers.demo")} <DemoTag />
        </h3>
        <Segmented<DemoMode>
          label={t("layers.demo")}
          value={demoMode}
          onChange={(v) => set({ demoMode: v, demoModeChosen: true })}
          options={[
            { v: "off", label: t("demo.off") },
            { v: "map", label: t("demo.map") },
            { v: "showcase", label: t("demo.showcase") },
          ]}
        />
        <p className="footnote mt-2 text-muted">{t("demo.explain")}</p>

        <div className="mt-6 divide-y divide-line overflow-hidden rounded-2xl bg-card">
          <button
            type="button"
            onClick={() => {
              set({ chromeHidden: true });
              onClose();
            }}
            className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] font-medium hover:bg-card-hover active:scale-100"
          >
            <IconExpand size={18} className="text-brand" />
            <span className="flex-1">{t("map.hidePanels")}</span>
          </button>
          <Link href="/settings" onClick={onClose} className="flex min-h-12 items-center gap-3 px-4 text-[15px] font-medium hover:bg-card-hover">
            <IconSettings size={18} className="text-brand" />
            <span className="flex-1">{t("settings.more")}</span>
            <IconChevron size={16} className="text-faint" />
          </Link>
        </div>
      </div>
    </div>
  );
}
