"use client";
// A rider's tickets: the list on this phone, and one ticket full screen with its QR code to show
// when boarding. A ticket opened from its link (QR) on another phone is kept there too.
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useNow } from "@/lib/fleet.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { useApp, useLocale, useT } from "@/lib/store.ts";
import { cancelTicket, fmtCode, getTicket, keepTicket, kigaliDay, kigaliHM, ticketLink, WINDOW_MS, type Ticket } from "@/lib/tickets.ts";
import BrandMark from "./BrandMark.tsx";
import { dayLabel } from "./BookSeat.tsx";
import { IconBack, IconChevron, IconTicket } from "./icons.tsx";
import RiderShell from "./rider/RiderShell.tsx";
import { RouteChip } from "./ui.tsx";

const STATUS_COLOR: Record<Ticket["status"], string> = {
  paid: "bg-live text-white",
  used: "bg-card text-muted",
  cancelled: "bg-card text-muted",
  expired: "bg-card text-muted",
  pending: "bg-demo-soft text-demo",
};

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useT();
  const router = useRouter();
  return (
    <div className="min-h-dvh bg-bg">
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-3 pb-[max(env(safe-area-inset-bottom),24px)]">
        <header className="flex items-center gap-2 py-1">
          <button
            type="button"
            onClick={() => (history.length > 1 ? router.back() : router.push("/go"))}
            aria-label={t("common.back")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-card"
          >
            <IconBack size={20} />
          </button>
          <h1 className="headline">{title}</h1>
          <Link href="/go" className="ml-auto" aria-label="K-connect">
            <BrandMark size={32} />
          </Link>
        </header>
        {children}
      </main>
    </div>
  );
}

function useRoute(ref: string | undefined) {
  const ix = useApp((s) => s.net);
  return ix?.net.routes.find((r) => r.ref === ref) ?? { ref: ref ?? "", color: "#888", altCode: null };
}

export function TicketView({ code }: { code: string }) {
  const t = useT();
  const locale = useLocale();
  const ix = useApp((s) => s.net);
  const saved = useApp((s) => s.tickets.find((x) => x.code === code));
  const hydrated = useHydrated();
  const now = useNow(30000);
  // the secret comes from the link after "#" (a scanned QR), or from this phone's list
  const fromHash = hydrated ? location.hash.slice(1) : "";
  const secret = /^[0-9a-f]{64}$/.test(fromHash) ? fromHash : (saved?.secret ?? null);
  const [ticket, setTicket] = useState<Ticket | null | undefined>(undefined);
  const [qr, setQr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const route = useRoute(ticket?.ref);

  useEffect(() => {
    if (!secret) return;
    let alive = true;
    const load = () =>
      getTicket(code, secret)
        .then((x) => {
          if (!alive) return;
          setTicket(x);
          if (x) keepTicket(code, secret, new Date(x.window).getTime());
        })
        .catch(() => alive && setTicket((v) => v ?? null));
    load();
    // a ticket waiting for its payment, or about to be checked, refreshes by itself
    const timer = setInterval(load, 15000);
    QRCode.toString(ticketLink(location.origin, code, secret), { type: "svg", margin: 1, errorCorrectionLevel: "M" }).then(
      (s) => alive && setQr(s),
    );
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [code, secret]);

  if (hydrated && !secret && useApp.persist.hasHydrated())
    return (
      <Shell title={t("tix.title")}>
        <p className="mt-6 rounded-2xl bg-card p-5 text-[17px]">{t("tix.notFound")}</p>
      </Shell>
    );
  if (ticket === undefined) return <Shell title={t("tix.code")}>{<p className="mt-6 text-muted">{t("common.loading")}</p>}</Shell>;
  if (!ticket || !secret)
    return (
      <Shell title={t("tix.title")}>
        <p className="mt-6 rounded-2xl bg-card p-5 text-[17px]">{t("tix.notFound")}</p>
      </Shell>
    );

  const g = ix?.patterns.get(ticket.pattern);
  const stopName = (k: number) => (g ? ix!.net.stops[g.pattern.stops[k]].name : "…");
  const start = new Date(ticket.window).getTime();
  const active = ticket.status === "paid";
  const boardStop = g ? ix!.net.stops[g.pattern.stops[ticket.fromK]] : null;

  const cancel = async () => {
    if (!window.confirm(t("tix.cancelConfirm"))) return;
    const r = await cancelTicket(code, secret).catch(() => null);
    if (r?.ok && r.ticket) {
      setTicket(r.ticket);
      setNote(t("tix.cancelledRefund"));
    } else setNote(r?.error === "too_late" ? t("tix.tooLate") : t("book.err.generic"));
  };

  return (
    <Shell title={t("tix.code")}>
      <article className="mt-4 overflow-hidden rounded-[24px] bg-card">
        <div className="p-5">
          <div className="flex items-center justify-between gap-2">
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_COLOR[ticket.status]}`}>
              {t(`tix.status.${ticket.status}` as never)}
            </span>
            {ticket.payMode === "test" && (
              <span className="rounded-full bg-demo-soft px-3 py-1 text-xs font-bold text-demo">{t("tix.test")}</span>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <RouteChip route={route} size="lg" />
            <span className="text-[17px] font-semibold">{t("go.toward", { to: ticket.to })}</span>
          </div>
          <p className="mt-3 text-2xl font-semibold tracking-[-0.02em]">
            {dayLabel(t, locale, kigaliDay(start), now)} · {kigaliHM(start)}–{kigaliHM(start + WINDOW_MS)}
          </p>
          <p className="mt-1 text-[15px] text-muted">
            {t("tix.leaves", { stop: stopName(ticket.fromK), from: kigaliHM(start), to: kigaliHM(start + WINDOW_MS) })}
          </p>
          <p className="text-[15px] text-muted">{t("tix.getOff", { stop: stopName(ticket.toK) })}</p>
        </div>
        {/* the part to show when boarding */}
        <div className={`border-t border-dashed border-line p-5 text-center ${active ? "" : "opacity-40 grayscale"}`}>
          {qr && (
            <div
              className="mx-auto w-full max-w-[260px] rounded-2xl bg-white p-3 [&_svg]:h-auto [&_svg]:w-full"
              dangerouslySetInnerHTML={{ __html: qr }}
            />
          )}
          <p className="mt-3 text-xs font-semibold text-muted">{t("tix.code")}</p>
          <p className="font-mono text-3xl font-bold tracking-[0.15em]">{fmtCode(ticket.code)}</p>
          {active && <p className="mt-2 text-sm text-muted">{t("tix.show")}</p>}
        </div>
        <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[15px]">
          <span className="text-muted">
            {ticket.phoneTail ? `${t(ticket.payMode === "airtel" ? "book.airtel" : "book.momo")} ···${ticket.phoneTail}` : ""}
          </span>
          <span className="font-semibold tabular">{t("tix.price", { n: ticket.price.toLocaleString("en-US") })}</span>
        </div>
      </article>

      {note && <p className="mt-4 rounded-2xl bg-card p-3 text-sm font-semibold">{note}</p>}
      <div className="mt-4 flex flex-col gap-2">
        {boardStop && active && (
          <Link
            href={`/stop/${boardStop.id}`}
            className="press flex h-12 items-center justify-center rounded-2xl bg-card text-[15px] font-semibold"
          >
            {t("tix.track")}
          </Link>
        )}
        {(ticket.status === "paid" || ticket.status === "pending") && start > now + 30 * 60000 && (
          <button type="button" onClick={cancel} className="h-12 rounded-2xl text-[15px] font-semibold text-danger">
            {t("tix.cancel")}
          </button>
        )}
      </div>
    </Shell>
  );
}

export function TicketList() {
  const t = useT();
  const now = useNow(30000);
  const locale = useLocale();
  const saved = useApp((s) => s.tickets);
  const [loaded, setLoaded] = useState<Record<string, Ticket | null>>({});

  useEffect(() => {
    let alive = true;
    for (const s of saved)
      getTicket(s.code, s.secret)
        .then((x) => alive && setLoaded((m) => ({ ...m, [s.code]: x })))
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [saved]);

  const rows = saved.map((s) => ({ s, x: loaded[s.code] })).sort((a, b) => a.s.at - b.s.at);
  const upcoming = rows.filter((r) => r.s.at + WINDOW_MS > now && r.x?.status !== "cancelled" && r.x?.status !== "used");
  const past = rows.filter((r) => !upcoming.includes(r)).reverse();

  const Row = ({ s, x }: (typeof rows)[number]) => (
    <li>
      <Link href={`/tickets/${s.code}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-card-hover">
        <IconTicket size={22} className="shrink-0 text-brand" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] font-semibold">{x ? t("tix.bus", { ref: x.ref, to: x.to }) : fmtCode(s.code)}</span>
          <span className="block text-[15px] text-muted">
            {dayLabel(t, locale, kigaliDay(s.at), now)} · {kigaliHM(s.at)}–{kigaliHM(s.at + WINDOW_MS)}
            {x && x.status !== "paid" ? ` · ${t(`tix.status.${x.status}` as never)}` : ""}
          </span>
        </span>
        <IconChevron size={18} className="shrink-0 text-faint" />
      </Link>
    </li>
  );

  return (
    <RiderShell active="tickets">
      <h1 className="title-1 mt-4">{t("tix.title")}</h1>
      {saved.length === 0 ? (
        <div className="mt-6 rounded-2xl bg-card p-5">
          <p className="text-[17px]">{t("tix.none")}</p>
          <Link href="/go" className="press mt-4 inline-flex h-12 items-center rounded-full bg-brand px-5 font-semibold text-brand-ink">
            {t("go.title")}
          </Link>
        </div>
      ) : (
        <>
          {upcoming.length > 0 && (
            <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl bg-card">
              {upcoming.map((r) => (
                <Row key={r.s.code} {...r} />
              ))}
            </ul>
          )}
          {past.length > 0 && (
            <>
              <h2 className="footnote mt-6 mb-2 px-1 font-semibold text-muted">{t("tix.past")}</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-card opacity-70">
                {past.map((r) => (
                  <Row key={r.s.code} {...r} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </RiderShell>
  );
}
