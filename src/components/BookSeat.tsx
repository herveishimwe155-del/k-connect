"use client";
// "Book a seat": one ride (a route direction, from one stop to another), a day up to a week ahead,
// the half hour the bus leaves the rider's stop (with the seats still free), and mobile money.
// The server checks everything again and sets the price; this page only shows it.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { rideFare } from "@/core/fares.ts";
import { useNow } from "@/lib/fleet.ts";
import { useLocale, useApp, useT } from "@/lib/store.ts";
import { book, bookingOptions, kigaliDay, kigaliHM, kigaliTime, WINDOW_MS, windowOf } from "@/lib/tickets.ts";
import { IconBack, IconTicket } from "./icons.tsx";
import { RouteChip } from "./ui.tsx";

/** "Today", "Tomorrow", or "Thu 16". */
export function dayLabel(t: ReturnType<typeof useT>, locale: string, day: string, now: number): string {
  if (day === kigaliDay(now)) return t("when.today");
  if (day === kigaliDay(now + 86400000)) return t("when.tomorrow");
  const d = new Date(`${day}T12:00:00+02:00`);
  try {
    return d.toLocaleDateString(locale === "rw" ? "en-GB" : locale, { weekday: "short", day: "numeric", timeZone: "Africa/Kigali" });
  } catch {
    return day.slice(5);
  }
}

export default function BookSeat() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const ix = useApp((s) => s.net);
  const g = ix?.patterns.get(params.get("pattern") ?? "");
  const fromK = Number(params.get("from"));
  const toK = Number(params.get("to"));
  const now = useNow(30000);
  const at = Number(params.get("at")) || now;

  const today = kigaliDay(now);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => kigaliDay(Date.parse(`${today}T12:00:00+02:00`) + i * 86400000)), [today]);
  const [day, setDay] = useState(() => (days.includes(kigaliDay(at)) ? kigaliDay(at) : days[0]));
  const [hm, setHm] = useState<string | null>(() => kigaliHM(windowOf(at)));
  // free seats for the chosen day (undefined while loading, null when this bus can't be booked)
  const [loaded, setLoaded] = useState<{ day: string; opts: { windows: Record<string, number>; testMode: boolean } | null } | null>(null);
  const opts = loaded?.day === day ? loaded.opts : undefined;
  const refresh = (d: string) =>
    bookingOptions(g!.pattern.id, d)
      .then((o) => setLoaded({ day: d, opts: o }))
      .catch(() => setLoaded({ day: d, opts: null }));
  const [phone, setPhone] = useState("");
  const [pay, setPay] = useState<"momo" | "airtel">("momo");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!g) return;
    let alive = true;
    bookingOptions(g.pattern.id, day)
      .then((o) => alive && setLoaded({ day, opts: o }))
      .catch(() => alive && setLoaded({ day, opts: null }));
    return () => {
      alive = false;
    };
  }, [g, day]);

  const valid = g && Number.isInteger(fromK) && Number.isInteger(toK) && fromK >= 0 && toK > fromK && toK < g.pattern.stops.length;
  if (!ix) return <p className="p-6 text-muted">{t("common.loading")}</p>;
  if (!valid) return <p className="p-6">{t("book.notBookable")}</p>;

  const stopName = (k: number) => ix.net.stops[g.pattern.stops[k]].name;
  const price = rideFare(g, fromK, toK);
  // half hours that haven't gone yet (the current one still counts: the bus may not have passed)
  const slots = Object.entries(opts?.windows ?? {})
    .map(([label, left]) => ({ label, left, start: kigaliTime(day, label) }))
    .filter((s) => s.start + WINDOW_MS > now)
    .sort((a, b) => a.start - b.start);
  const chosen = slots.find((s) => s.label === hm && s.left > 0) ?? null;
  const phoneOk = /^(\+?250|0)?7[2389]\d{7}$/.test(phone.replace(/[\s-]/g, ""));

  const submit = async () => {
    if (!chosen || !phoneOk) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await book({ pattern: g.pattern.id, fromK, toK, window: new Date(chosen.start).toISOString(), phone, pay, lang: locale });
      if (r.ok && r.ticket) {
        router.push(`/tickets/${r.ticket.code}`);
        return;
      }
      const key = `book.err.${r.error}`;
      setErr(
        t(
          (["full", "bad_phone", "limit", "bad_time", "not_bookable", "too_many_attempts"].includes(String(r.error))
            ? key
            : "book.err.generic") as never,
        ),
      );
      if (r.error === "full") refresh(day);
    } catch {
      setErr(t("book.err.generic"));
    }
    setBusy(false);
  };

  return (
    <div className="min-h-dvh bg-bg">
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-3 pb-[max(env(safe-area-inset-bottom),24px)]">
        <header className="flex items-center gap-2 py-1">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={t("common.back")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-card"
          >
            <IconBack size={20} />
          </button>
          <h1 className="headline">{t("book.title")}</h1>
        </header>

        <section className="mt-4 rounded-[22px] bg-card p-5">
          <div className="flex flex-wrap items-center gap-2">
            <RouteChip route={g.route} size="lg" />
            <span className="text-[17px] font-semibold">{t("go.toward", { to: g.pattern.to })}</span>
          </div>
          <ol className="mt-4 flex flex-col gap-2 text-[15px]">
            <li className="flex items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-full bg-live" />
              <span className="min-w-0 flex-1 truncate font-semibold">{stopName(fromK)}</span>
            </li>
            <li className="flex items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-full bg-danger" />
              <span className="min-w-0 flex-1 truncate font-semibold">{stopName(toK)}</span>
            </li>
          </ol>
          <p className="mt-4 text-3xl font-semibold tracking-[-0.03em] tabular">{t("tix.price", { n: price.toLocaleString("en-US") })}</p>
        </section>

        {opts === null ? (
          <p className="mt-5 rounded-2xl bg-card p-5 text-[17px]">{t("book.notBookable")}</p>
        ) : (
          <>
            <h2 className="footnote mt-6 mb-2 px-1 font-semibold text-muted">{t("book.day")}</h2>
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {days.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDay(d)}
                  aria-pressed={d === day}
                  className={`h-11 shrink-0 rounded-full px-4 text-[15px] font-semibold ${d === day ? "bg-text text-bg" : "bg-card"}`}
                >
                  {dayLabel(t, locale, d, now)}
                </button>
              ))}
            </div>

            <h2 className="footnote mt-6 mb-2 px-1 font-semibold text-muted">{t("book.time", { stop: stopName(fromK) })}</h2>
            {opts === undefined ? (
              <p className="px-1 text-muted">{t("common.loading")}</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {slots.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    disabled={s.left <= 0}
                    onClick={() => setHm(s.label)}
                    aria-pressed={chosen?.label === s.label}
                    className={`flex flex-col items-center rounded-2xl px-2 py-2.5 disabled:opacity-40 ${chosen?.label === s.label ? "bg-brand text-brand-ink" : "bg-card"}`}
                  >
                    <span className="text-[17px] font-semibold tabular">
                      {s.label}–{kigaliHM(s.start + WINDOW_MS)}
                    </span>
                    <span className={`text-xs ${chosen?.label === s.label ? "" : s.left <= 3 ? "text-danger" : "text-muted"}`}>
                      {s.left > 0 ? t("book.seatsLeft", { n: s.left }) : t("book.full")}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <h2 className="footnote mt-6 mb-2 px-1 font-semibold text-muted">{t("book.payWith")}</h2>
            <div className="grid grid-cols-2 gap-2">
              {(["momo", "airtel"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPay(p)}
                  aria-pressed={pay === p}
                  className={`h-12 rounded-2xl text-[15px] font-semibold ${pay === p ? "bg-text text-bg" : "bg-card"}`}
                >
                  {t(p === "momo" ? "book.momo" : "book.airtel")}
                </button>
              ))}
            </div>
            <label className="mt-3 block">
              <span className="footnote mb-1 block px-1 font-semibold text-muted">{t("book.phone")}</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                placeholder="078 123 4567"
                maxLength={16}
                className="h-14 w-full rounded-2xl bg-card px-4 text-lg tabular outline-none focus:ring-2 focus:ring-brand"
              />
              <span className="footnote mt-1 block px-1 text-muted">{t("book.phoneNote")}</span>
            </label>

            {opts?.testMode && <p className="mt-4 rounded-2xl bg-demo-soft p-3 text-sm font-semibold text-demo">{t("book.testMode")}</p>}
            {err && (
              <p className="mt-4 rounded-2xl bg-card p-3 text-sm font-semibold text-danger" role="alert">
                {err}
              </p>
            )}
            <button
              type="button"
              disabled={busy || !chosen || !phoneOk}
              onClick={submit}
              className="press mt-4 flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand text-lg font-semibold text-brand-ink disabled:opacity-50"
            >
              <IconTicket size={22} /> {t("book.pay", { n: price.toLocaleString("en-US") })}
            </button>
            <p className="footnote mt-3 px-1 text-muted">{t("book.howItWorks")}</p>
          </>
        )}

        <footer className="mt-auto pt-8 text-center">
          <Link href="/tickets" className="text-[15px] font-semibold text-brand">
            {t("go.myTickets")}
          </Link>
        </footer>
      </main>
    </div>
  );
}
