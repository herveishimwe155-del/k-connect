"use client";
// "Report a problem" at the bottom of a stop, bus, bus park or route page. Anonymous: only what
// went wrong and where is sent; the owner reads it in the control centre.
import { useState } from "react";
import { rpc, type RpcResult } from "@/lib/api.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconCheck, IconChevron, IconFlag } from "../icons.tsx";

export type ReportKind = "no_show" | "late" | "minutes_wrong" | "stop_wrong" | "bus_wrong" | "full" | "board_wrong" | "other";

/** The choices that make sense on each kind of page. */
export const REPORT_KINDS: Record<"stop" | "bus" | "park" | "route", ReportKind[]> = {
  stop: ["no_show", "late", "minutes_wrong", "stop_wrong", "other"],
  bus: ["bus_wrong", "late", "full", "minutes_wrong", "other"],
  park: ["board_wrong", "no_show", "full", "other"],
  route: ["no_show", "late", "stop_wrong", "other"],
};

export default function ReportProblem({ on, about }: { on: keyof typeof REPORT_KINDS; about: { stop?: string; park?: string; pattern?: string; bus?: string } }) {
  const t = useT();
  const locale = useApp((s) => s.locale) ?? "en";
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ReportKind | null>(null);
  const [note, setNote] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "tooMany" | "failed">("idle");

  const send = async () => {
    if (!kind) return;
    setState("sending");
    try {
      const r = await rpc<RpcResult>("kc_report", { p: { kind, note, locale, ...about } });
      setState(r.ok ? "sent" : r.error === "too_many" ? "tooMany" : "failed");
    } catch {
      setState("failed");
    }
  };

  if (state === "sent")
    return (
      <p className="mt-6 flex items-center gap-2 rounded-2xl bg-live-soft px-4 py-3 text-sm font-semibold text-live" role="status">
        <IconCheck size={18} /> {t("report.thanks")}
      </p>
    );

  return (
    <section className="mt-6 overflow-hidden rounded-2xl bg-card">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[15px] font-medium hover:bg-card-hover active:scale-100"
      >
        <IconFlag size={18} className="text-muted" />
        <span className="flex-1">{t("report.open")}</span>
        <IconChevron size={16} className={`text-faint transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
      </button>
      {open && (
        <div className="rise border-t border-line px-4 pt-3 pb-4">
          <p className="footnote mb-2 font-semibold text-muted">{t("report.title")}</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("report.title")}>
            {REPORT_KINDS[on].map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`rounded-full px-3 py-2 text-sm font-semibold ${kind === k ? "bg-brand text-brand-ink" : "bg-surface text-text hover:bg-card-hover"}`}
              >
                {t(`report.${k}`)}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 500))}
            rows={2}
            placeholder={t("report.note")}
            aria-label={t("report.note")}
            className="mt-3 w-full resize-none rounded-[10px] border border-transparent bg-surface px-3 py-2 text-[15px] outline-none placeholder:text-faint focus:border-brand"
          />
          {(state === "tooMany" || state === "failed") && (
            <p className="mt-2 text-sm font-semibold text-danger" role="alert">
              {t(state === "tooMany" ? "report.tooMany" : "report.failed")}
            </p>
          )}
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="footnote text-muted">{t("report.private")}</span>
            <button
              type="button"
              disabled={!kind || state === "sending"}
              onClick={send}
              className="h-10 shrink-0 rounded-full bg-brand px-4 text-sm font-semibold text-brand-ink disabled:opacity-40"
            >
              {t("report.send")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
