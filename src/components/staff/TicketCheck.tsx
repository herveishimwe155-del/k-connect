"use client";
// Bus park agents (and drivers) check seat tickets: scan the rider's QR code with the phone camera,
// or type the 8-letter code, then "Let them on" marks the ticket used so it can't be shown twice.
import { useEffect, useRef, useState } from "react";
import { rpc } from "@/lib/api.ts";
import { useNow } from "@/lib/fleet.ts";
import { fmtClock } from "@/lib/format.ts";
import { useApp, useLocale, useT } from "@/lib/store.ts";
import { fmtCode, kigaliDay, kigaliHM, parseTicket, WINDOW_MS, type Ticket } from "@/lib/tickets.ts";
import { dayLabel } from "../BookSeat.tsx";
import { IconCheck, IconClose } from "../icons.tsx";
import { RouteChip } from "../ui.tsx";

interface Result {
  ok: boolean;
  error?: string;
  ticket?: Ticket;
}
interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>;
}
declare global {
  interface Window {
    BarcodeDetector?: new (o: { formats: string[] }) => Detector;
  }
}

const field = "h-12 rounded-2xl border border-card-line bg-card px-4 text-base font-semibold outline-none focus:ring-2 focus:ring-brand";

export default function TicketCheck({ token }: { token: string }) {
  const t = useT();
  const locale = useLocale();
  const ix = useApp((s) => s.net);
  const [typed, setTyped] = useState("");
  const [current, setCurrent] = useState<{ code: string; secret: string | null } | null>(null);
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [camErr, setCamErr] = useState(false);
  const [boarded, setBoarded] = useState(false);
  const now = useNow(30000);
  const video = useRef<HTMLVideoElement>(null);

  const check = async (c: { code: string; secret: string | null }, use = false) => {
    setBusy(true);
    setCurrent(c);
    const r = await rpc<Result>("kc_staff_ticket", { p_token: token, p_code: c.code, p_secret: c.secret, p_use: use }).catch(() => ({
      ok: false,
      error: "network",
    }));
    setRes(r);
    setBoarded(use && r.ok);
    setBusy(false);
  };

  // camera scanning (phones whose browser can read QR codes; the others type the code)
  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null;
    let stop = false;
    (async () => {
      try {
        if (!window.BarcodeDetector) throw new Error("no detector");
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        while (!stop) {
          const codes = await detector.detect(v).catch(() => []);
          const hit = codes.map((c) => parseTicket(c.rawValue)).find(Boolean);
          if (hit) {
            setScanning(false);
            navigator.vibrate?.(80);
            check(hit);
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setCamErr(true);
        setScanning(false);
      }
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [scanning]); // eslint-disable-line react-hooks/exhaustive-deps

  const tk = res?.ticket;
  const g = tk && ix?.patterns.get(tk.pattern);
  const stop = (k: number) => (g ? ix!.net.stops[g.pattern.stops[k]].name : "");
  const start = tk ? new Date(tk.window).getTime() : 0;
  const route = ix?.net.routes.find((r) => r.ref === tk?.ref) ?? { ref: tk?.ref ?? "", color: "#888", altCode: null };
  const message = !res
    ? null
    : boarded
      ? { good: true, text: t("chk.boarded") }
      : res.ok && tk?.status === "paid"
        ? { good: true, text: t("chk.valid") }
        : res.error === "wrong_time"
          ? {
              good: false,
              text: t("chk.wrongTime", {
                day: dayLabel(t, locale, kigaliDay(start), now),
                from: kigaliHM(start),
                to: kigaliHM(start + WINDOW_MS),
              }),
            }
          : tk?.status === "used"
            ? { good: false, text: t("chk.used", { time: fmtClock(new Date(tk.usedAt!).getTime()) }) }
            : tk
              ? { good: false, text: t("chk.notValid", { status: t(`tix.status.${tk.status}` as never) }) }
              : { good: false, text: res.error === "network" ? t("book.err.generic") : t("chk.notFound") };

  return (
    <section className="panel flex flex-col gap-3 rounded-[20px] p-5">
      <h2 className="text-lg font-semibold tracking-tight">{t("chk.title")}</h2>
      {scanning ? (
        <>
          <video ref={video} playsInline muted className="aspect-square w-full rounded-2xl bg-black object-cover" />
          <button type="button" onClick={() => setScanning(false)} className="h-12 rounded-2xl bg-card font-semibold">
            {t("chk.stopScan")}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => {
            setCamErr(false);
            setRes(null);
            setScanning(true);
          }}
          className="h-14 rounded-2xl bg-brand text-lg font-bold text-brand-ink"
        >
          {t("chk.scan")}
        </button>
      )}
      {camErr && <p className="text-sm text-muted">{t("chk.noCamera")}</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const p = parseTicket(typed);
          if (p) check(p);
        }}
      >
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value.toUpperCase())}
          placeholder={t("chk.code")}
          aria-label={t("chk.code")}
          autoCapitalize="characters"
          maxLength={12}
          className={`${field} min-w-0 flex-1 font-mono tracking-widest`}
        />
        <button
          type="submit"
          disabled={busy || !parseTicket(typed)}
          className="h-12 rounded-2xl bg-card px-4 font-semibold disabled:opacity-50"
        >
          {t("chk.check")}
        </button>
      </form>

      {message && (
        <div className={`rise rounded-2xl p-4 ${message.good ? "bg-live-soft" : "bg-danger/10"}`} role="status">
          <p className={`flex items-center gap-2 text-lg font-bold ${message.good ? "text-live" : "text-danger"}`}>
            {message.good ? <IconCheck size={22} /> : <IconClose size={22} />} {message.text}
          </p>
          {tk && (
            <div className="mt-3 text-[15px]">
              <div className="flex flex-wrap items-center gap-2">
                <RouteChip route={route} />
                <span className="font-semibold">{t("go.toward", { to: tk.to })}</span>
              </div>
              <p className="mt-2">
                {dayLabel(t, locale, kigaliDay(start), now)} · {kigaliHM(start)}–{kigaliHM(start + WINDOW_MS)}
              </p>
              <p className="text-muted">
                {stop(tk.fromK)} → {stop(tk.toK)}
              </p>
              <p className="mt-1 font-mono text-sm text-muted">
                {fmtCode(tk.code)}
                {tk.payMode === "test" ? ` · ${t("tix.test")}` : ""}
              </p>
            </div>
          )}
          {res?.ok && tk?.status === "paid" && current && (
            <button
              type="button"
              disabled={busy}
              onClick={() => check(current, true)}
              className="mt-4 h-14 w-full rounded-2xl bg-live text-lg font-bold text-white disabled:opacity-50"
            >
              {t("chk.let")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
