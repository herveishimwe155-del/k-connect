"use client";
import { useState } from "react";
import type { BoardRow } from "@/core/board.ts";
import { addAlert, alertSupport, removeAlert } from "@/lib/alerts.ts";
import { useNow } from "@/lib/fleet.ts";
import { useApp, useT, type MessageKeyT } from "@/lib/store.ts";
import { IconBell } from "../icons.tsx";
import { Card, Pill, RouteChip } from "../ui.tsx";

const MINUTES = [3, 5, 10];

/** "Alert me" on a stop page: pick a route + how many minutes before. */
export default function AlertBox({ rows }: { rows: BoardRow[] }) {
  const t = useT();
  const alerts = useApp((s) => s.alerts);
  const [pid, setPid] = useState(rows[0]?.pattern.pattern.id ?? "");
  const [minutes, setMinutes] = useState(5);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<MessageKeyT | null>(null);
  const now = useNow(60000);
  const here = alerts.filter((a) => a.expiresAt > now && rows.some((r) => r.pattern.pattern.id === a.patternId && r.k === a.k));
  const row = rows.find((r) => r.pattern.pattern.id === pid) ?? rows[0];
  if (!row) return null;
  const support = alertSupport();

  return (
    <Card className="mt-4 p-3">
      <h3 className="flex items-center gap-2 font-bold">
        <IconBell size={18} className="text-brand" /> {t("alert.title")}
      </h3>
      {here.map((a) => {
        const r = rows.find((x) => x.pattern.pattern.id === a.patternId)!;
        return (
          <div key={a.id} className="mt-2 flex items-center gap-2 rounded-xl bg-live-soft px-3 py-2 text-sm font-semibold text-live">
            <span className="flex-1">{t("alert.on", { ref: r.pattern.pattern.ref, to: r.pattern.pattern.to, n: a.minutes })}</span>
            <button type="button" onClick={() => removeAlert(a)} className="rounded-lg bg-surface px-2 py-1 text-xs text-danger">
              {t("alert.cancel")}
            </button>
          </div>
        );
      })}
      {support === "ios-install" && <p className="mt-2 text-sm text-muted">{t("alert.ios")}</p>}
      {support === "unsupported" && <p className="mt-2 text-sm text-muted">{t("alert.unsupported")}</p>}
      {support === "denied" && <p className="mt-2 text-sm text-danger">{t("alert.denied")}</p>}
      {support === "ok" && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label={t("alert.route")}>
            {rows.map((r) => (
              <button
                key={r.pattern.pattern.id}
                type="button"
                role="radio"
                aria-checked={r.pattern.pattern.id === row.pattern.pattern.id}
                onClick={() => setPid(r.pattern.pattern.id)}
                className={`flex items-center gap-1.5 rounded-full border px-2 py-1 text-sm font-semibold ${r.pattern.pattern.id === row.pattern.pattern.id ? "border-brand bg-brand-soft" : "border-line"}`}
              >
                <RouteChip route={r.pattern.route} size="sm" /> → {r.pattern.pattern.to}
              </button>
            ))}
          </div>
          <p className="mt-3 text-sm text-muted">{t("alert.when")}</p>
          <div className="mt-1.5 flex gap-1.5">
            {MINUTES.map((m) => (
              <Pill key={m} active={minutes === m} onClick={() => setMinutes(m)}>
                {t("alert.minutes", { n: m })}
              </Pill>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setMsg(null);
              setMsg(await addAlert(row.pattern.pattern.id, row.k, minutes));
              setBusy(false);
            }}
            className="mt-3 h-11 w-full rounded-2xl bg-brand text-sm font-extrabold text-brand-ink disabled:opacity-60"
          >
            {busy ? t("alert.working") : t("alert.turnOn")}
          </button>
          {msg && <p className="mt-2 text-sm text-danger">{t(msg)}</p>}
        </>
      )}
      <p className="mt-2 text-xs text-faint">{t("alert.liveOnly")}</p>
    </Card>
  );
}
