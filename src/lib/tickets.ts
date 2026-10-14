"use client";
// Seat tickets: plan ahead, pick the half hour the bus leaves your stop, pay, show the QR code.
// There is no account: the ticket's code and secret are kept on this phone (store.tickets); the
// ticket itself (route, time, price, paid, used) lives on the server, which also sets the price.
import { useEffect, useState } from "react";
import { rpc, type RpcResult } from "./api.ts";
import { useApp } from "./store.ts";

export type TicketStatus = "pending" | "paid" | "used" | "cancelled" | "expired";
export interface Ticket {
  code: string;
  pattern: string;
  ref: string;
  to: string;
  fromK: number;
  toK: number;
  /** ISO time: the bus passes the boarding stop between this and 30 minutes later */
  window: string;
  price: number;
  status: TicketStatus;
  payMode: "test" | "momo" | "airtel";
  phoneTail: string | null;
  paidAt: string | null;
  usedAt: string | null;
  cancelledAt: string | null;
}

export const WINDOW_MS = 30 * 60 * 1000;
/** "K7Q4-2M9X" */
export const fmtCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

/** What the QR code holds: a link that opens the ticket, with its secret after "#" (never sent to a server log). */
export const ticketLink = (origin: string, code: string, secret: string) => `${origin}/tickets/${code}#${secret}`;
/** Read a scanned QR code or a typed code. */
export function parseTicket(text: string): { code: string; secret: string | null } | null {
  const m = text.match(/tickets\/([0-9A-Z]{8})(?:#([0-9a-f]{64}))?/i);
  if (m) return { code: m[1].toUpperCase(), secret: m[2] ?? null };
  const c = text.toUpperCase().replace(/[^0-9A-Z]/g, "");
  return c.length === 8 ? { code: c, secret: null } : null;
}

// which route numbers take bookings: fetched once per visit
let bookable: Promise<Set<string>> | null = null;
export function loadBookable(): Promise<Set<string>> {
  bookable ??= rpc<string[]>("kc_bookable")
    .then((r) => new Set(r))
    .catch(() => {
      bookable = null;
      return new Set<string>();
    });
  return bookable;
}
export function useBookable(): Set<string> {
  const [s, setS] = useState<Set<string>>(new Set());
  useEffect(() => {
    let alive = true;
    loadBookable().then((x) => alive && setS(x));
    return () => {
      alive = false;
    };
  }, []);
  return s;
}

/** Free seats per half hour ("07:30" → 12) for one route direction on one day (YYYY-MM-DD, Kigali). */
export async function bookingOptions(pattern: string, day: string): Promise<{ windows: Record<string, number>; testMode: boolean } | null> {
  const r = await rpc<{ ok: boolean; bookable: boolean; testMode?: boolean; windows?: Record<string, number> }>("kc_booking_options", {
    p_pattern: pattern,
    p_day: day,
  });
  return r.ok && r.bookable ? { windows: r.windows ?? {}, testMode: r.testMode !== false } : null;
}

export async function book(p: {
  pattern: string;
  fromK: number;
  toK: number;
  window: string;
  phone: string;
  pay: "momo" | "airtel";
  lang: string;
}) {
  const r = await rpc<RpcResult & { secret?: string; ticket?: Ticket }>("kc_book", { p });
  if (r.ok && r.ticket && r.secret) {
    const st = useApp.getState();
    st.set({
      tickets: [
        { code: r.ticket.code, secret: r.secret, at: new Date(r.ticket.window).getTime() },
        ...st.tickets.filter((x) => x.code !== r.ticket!.code),
      ],
    });
  }
  return r;
}

export async function getTicket(code: string, secret: string): Promise<Ticket | null> {
  const r = await rpc<{ ok: boolean; ticket?: Ticket }>("kc_ticket", { p_code: code, p_secret: secret });
  return r.ok ? r.ticket! : null;
}

export async function cancelTicket(code: string, secret: string) {
  return rpc<RpcResult & { ticket?: Ticket; refund?: boolean }>("kc_ticket_cancel", { p_code: code, p_secret: secret });
}

/** A ticket opened from its link on another phone is kept on this one too. */
export function keepTicket(code: string, secret: string, at: number) {
  const st = useApp.getState();
  if (!st.tickets.some((x) => x.code === code)) st.set({ tickets: [{ code, secret, at }, ...st.tickets] });
}

/** Kigali date (YYYY-MM-DD) and half-hour label ("07:30") for a time. */
export function kigaliDay(ms: number): string {
  return new Date(ms + 2 * 3600_000).toISOString().slice(0, 10);
}
export function kigaliHM(ms: number): string {
  return new Date(ms + 2 * 3600_000).toISOString().slice(11, 16);
}
/** The half hour (ms) that contains this time. */
export const windowOf = (ms: number) => Math.floor(ms / WINDOW_MS) * WINDOW_MS;
/** A Kigali day + "HH:MM" back to a time (Rwanda is UTC+2 all year). */
export const kigaliTime = (day: string, hm: string) => Date.parse(`${day}T${hm}:00+02:00`);
