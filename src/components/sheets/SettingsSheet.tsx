"use client";
// Settings on this phone, grouped like a phone's own settings: appearance, map, what shows on the
// map screen, language, data, alerts, privacy and about. Everything is saved on the phone only.
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { LOCALES, LOCALE_NAMES } from "@/i18n/index.ts";
import { removeAlert } from "@/lib/alerts.ts";
import { forgetThisPhone } from "@/lib/forget.ts";
import { useApp, useT, type DemoMode, type MapStyle, type TextSize, type Theme } from "@/lib/store.ts";
import { IconChevron, IconClose, IconDownload, IconExpand } from "../icons.tsx";
import { DemoTag, EstimatedTag, LiveTag, RouteChip, Segmented, Switch } from "../ui.tsx";
import { SheetHeader, useFocus } from "./common.tsx";

function Group({ title, footer, children }: { title: string; footer?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="footnote mb-2 px-1 font-semibold text-muted">{title}</h2>
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-card">{children}</div>
      {footer && <p className="footnote mt-2 px-1 text-pretty text-muted">{footer}</p>}
    </section>
  );
}

/** One setting: its name on the left, the control on the right (or underneath when it needs room). */
function Row({ label, children, stacked }: { label: ReactNode; children: ReactNode; stacked?: boolean }) {
  return stacked ? (
    <div className="flex flex-col gap-2.5 px-4 py-3">
      <span className="text-[15px] font-medium">{label}</span>
      {children}
    </div>
  ) : (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span className="text-[15px] font-medium">{label}</span>
      {children}
    </div>
  );
}

export default function SettingsSheet() {
  const t = useT();
  const router = useRouter();
  const s = useApp();
  const set = s.set;
  useFocus(null);

  const reset = () => {
    if (!window.confirm(t("settings.resetConfirm"))) return;
    set({
      demoMode: "map",
      demoModeChosen: false,
      theme: "auto",
      themeChosen: false,
      mapStyle: "map",
      view3d: true,
      lookChosen: false,
      textSize: "normal",
      reduceMotion: false,
      showStatus: true,
      showForecast: true,
      dataSaver: false,
      countVisits: true,
      home: "simple",
    });
  };

  return (
    <div className="pb-6">
      <SheetHeader title={t("settings.title")} />

      <Group title={t("settings.appearance")}>
        <Row label={t("settings.theme")} stacked>
          <Segmented<Theme>
            label={t("settings.theme")}
            value={s.theme}
            onChange={(v) => set({ theme: v, themeChosen: v !== "auto" })}
            options={[
              { v: "auto", label: t("theme.auto") },
              { v: "light", label: t("theme.light") },
              { v: "dark", label: t("theme.dark") },
            ]}
          />
        </Row>
        <Row label={t("settings.textSize")} stacked>
          <Segmented<TextSize>
            label={t("settings.textSize")}
            value={s.textSize}
            onChange={(v) => set({ textSize: v })}
            options={[
              { v: "normal", label: t("text.normal") },
              { v: "large", label: t("text.large") },
            ]}
          />
        </Row>
        <Row label={t("settings.reduceMotion")}>
          <Switch label={t("settings.reduceMotion")} on={s.reduceMotion} onChange={(on) => set({ reduceMotion: on })} />
        </Row>
      </Group>
      <p className="footnote mt-2 px-1 text-muted">{t("settings.reduceMotionNote")}</p>

      <Group title={t("settings.startWith")}>
        <Row label={t("settings.startWith")} stacked>
          <Segmented<"map" | "simple">
            label={t("settings.startWith")}
            value={s.home}
            onChange={(v) => set({ home: v })}
            options={[
              { v: "map", label: t("start.map") },
              { v: "simple", label: t("start.simple") },
            ]}
          />
        </Row>
        <Link href="/go" className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-[15px] font-medium text-brand hover:bg-card-hover">
          {t("start.simple")}
          <IconChevron size={16} className="shrink-0 text-faint" />
        </Link>
      </Group>

      <Group title={t("settings.map")} footer={t("layers.view3dExplain")}>
        <Row label={t("layers.mapStyle")} stacked>
          <Segmented<MapStyle>
            label={t("layers.mapStyle")}
            value={s.mapStyle}
            onChange={(v) => set({ mapStyle: v, lookChosen: true })}
            options={[
              { v: "map", label: t("style.map") },
              { v: "satellite", label: t("style.satellite") },
            ]}
          />
        </Row>
        <Row label={t("layers.view")} stacked>
          <Segmented<"2d" | "3d">
            label={t("layers.view")}
            value={s.view3d ? "3d" : "2d"}
            onChange={(v) => set({ view3d: v === "3d", lookChosen: true })}
            options={[
              { v: "2d", label: "2D" },
              { v: "3d", label: "3D" },
            ]}
          />
        </Row>
        <Row
          label={
            <span className="flex items-center gap-2">
              {t("layers.demo")} <DemoTag />
            </span>
          }
          stacked
        >
          <Segmented<DemoMode>
            label={t("layers.demo")}
            value={s.demoMode}
            onChange={(v) => set({ demoMode: v, demoModeChosen: true })}
            options={[
              { v: "off", label: t("demo.off") },
              { v: "map", label: t("demo.map") },
              { v: "showcase", label: t("demo.showcase") },
            ]}
          />
        </Row>
      </Group>

      <Group title={t("settings.onScreen")} footer={t("settings.cleanMapNote")}>
        <Row label={t("settings.showStatus")}>
          <Switch label={t("settings.showStatus")} on={s.showStatus} onChange={(on) => set({ showStatus: on })} />
        </Row>
        <Row label={t("settings.showForecast")}>
          <Switch label={t("settings.showForecast")} on={s.showForecast} onChange={(on) => set({ showForecast: on })} />
        </Row>
        <button
          type="button"
          onClick={() => {
            set({ chromeHidden: true });
            router.push("/map");
          }}
          className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-[15px] font-medium text-brand hover:bg-card-hover active:scale-100"
        >
          <IconExpand size={18} />
          {t("settings.cleanMap")}
        </button>
      </Group>

      <Group title={t("settings.language")}>
        <div className="grid grid-cols-2 gap-2 p-3">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              lang={l}
              onClick={() => set({ locale: l })}
              aria-pressed={s.locale === l}
              className={`h-10 rounded-[10px] text-sm font-semibold ${s.locale === l ? "bg-brand text-brand-ink" : "bg-surface text-text hover:bg-card-hover"}`}
            >
              {LOCALE_NAMES[l]}
            </button>
          ))}
        </div>
      </Group>

      <Group title={t("settings.data")} footer={t("settings.dataSaverNote")}>
        <Row label={t("settings.dataSaver")}>
          <Switch label={t("settings.dataSaver")} on={s.dataSaver} onChange={(on) => set({ dataSaver: on })} />
        </Row>
      </Group>

      <Group title={t("settings.alerts")} footer={t("alert.liveOnly")}>
        {s.alerts.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted">{t("settings.noAlerts")}</p>
        ) : (
          s.alerts.map((a) => {
            const g = s.net?.patterns.get(a.patternId);
            const stop = g && s.net ? s.net.net.stops[g.pattern.stops[a.k]] : null;
            return (
              <div key={a.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                {g && <RouteChip route={g.route} size="sm" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{g ? `→ ${g.pattern.to}` : a.patternId}</p>
                  <p className="footnote truncate text-muted">
                    {stop?.name ?? ""} · {t("alert.minutes", { n: a.minutes })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeAlert(a)}
                  aria-label={t("alert.cancel")}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-card-hover hover:text-text"
                >
                  <IconClose size={18} />
                </button>
              </div>
            );
          })
        )}
      </Group>

      <Group title={t("settings.privacy")} footer={t("settings.countVisitsNote")}>
        <Row label={t("settings.countVisits")}>
          <Switch label={t("settings.countVisits")} on={s.countVisits} onChange={(on) => set({ countVisits: on })} />
        </Row>
      </Group>

      <Group title={t("settings.privacyPolicy")} footer={t("settings.forgetNote")}>
        <Link href="/privacy" className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-[15px] font-medium hover:bg-card-hover">
          {t("settings.privacyPolicy")}
          <IconChevron size={16} className="shrink-0 text-faint" />
        </Link>
        <Link href="/terms" className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-[15px] font-medium hover:bg-card-hover">
          {t("settings.terms")}
          <IconChevron size={16} className="shrink-0 text-faint" />
        </Link>
        <button
          type="button"
          onClick={() => window.confirm(t("settings.forgetConfirm")) && forgetThisPhone()}
          className="flex min-h-12 w-full items-center px-4 py-2 text-left text-[15px] font-medium text-danger hover:bg-card-hover active:scale-100"
        >
          {t("settings.forget")}
        </button>
      </Group>

      <Group title={t("settings.about")}>
        <div className="px-4 py-3">
          <div className="mb-2 flex flex-wrap gap-2">
            <LiveTag />
            <EstimatedTag />
            <DemoTag />
          </div>
          <p className="text-sm leading-relaxed text-muted">{t("home.howItWorksBody")}</p>
        </div>
        <Link href="/" className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-[15px] font-medium hover:bg-card-hover">
          {t("about.site")}
          <IconChevron size={16} className="shrink-0 text-faint" />
        </Link>
        <a
          href="/gtfs/k-connect-gtfs.zip"
          download
          className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 text-[15px] font-medium hover:bg-card-hover"
        >
          {t("about.gtfs")}
          <IconDownload size={16} className="shrink-0 text-faint" />
        </a>
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
          className="flex min-h-12 items-center px-4 py-2 text-sm text-muted hover:bg-card-hover"
        >
          {t("about.data")}
        </a>
      </Group>

      <div className="mt-6 overflow-hidden rounded-2xl bg-card">
        <button
          type="button"
          onClick={reset}
          className="flex min-h-12 w-full items-center justify-center px-4 text-[15px] font-semibold text-danger hover:bg-card-hover active:scale-100"
        >
          {t("settings.reset")}
        </button>
      </div>
    </div>
  );
}
