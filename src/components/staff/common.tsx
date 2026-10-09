"use client";
// Shared by the driver and bus agent dashboards: saved sign-in, the glass frame, sign-in by code,
// and the WhatsApp message that hands a new code to a driver or agent.
import { useState, type ReactNode } from "react";
import { LOCALES, LOCALE_NAMES } from "@/i18n/index.ts";
import { rpc, type RpcResult } from "@/lib/api.ts";
import { useApp, useT } from "@/lib/store.ts";
import BrandMark from "../BrandMark.tsx";
import { Backdrop } from "../site/parts.tsx";
import ThemeToggle from "../ThemeToggle.tsx";

/** The saved session (the key kept its old name so people signed in before the rename stay signed in). */
export const TOKEN_KEY = "k-connect-conductor";

export const storage = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string | null) {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {}
  },
};

export type Role = "driver" | "agent";

export interface Me {
  ok: boolean;
  error?: string;
  name: string;
  role: Role;
  park: string | null;
  trip?: { id: string; pattern: string; plate: string | null; crowding: "many" | "some" | "full" | null } | null;
  today?: { trips: number; minutes: number };
  recent?: { pattern: string; plate: string | null; started: string; ended: string | null }[];
  plates?: string[];
}

export function LanguagePicker() {
  const locale = useApp((s) => s.locale) ?? "en";
  const set = useApp((s) => s.set);
  return (
    <div className="flex flex-wrap justify-center gap-1.5">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => set({ locale: l })}
          className={`rounded-full px-3 py-1.5 text-sm font-semibold ${locale === l ? "bg-brand text-brand-ink" : "bg-card text-muted"}`}
        >
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

export function StaffShell({ title, name, children, wide = false }: { title: string; name?: string; children: ReactNode; wide?: boolean }) {
  const t = useT();
  return (
    <div className="relative isolate min-h-dvh bg-bg">
      <Backdrop />
      <main className={`mx-auto flex min-h-dvh flex-col gap-4 px-4 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] ${wide ? "max-w-3xl" : "max-w-md"}`}>
        <header className="glass flex items-center gap-3 rounded-[24px] py-2 pr-2 pl-3">
          <BrandMark size={40} />
          <div className="min-w-0 flex-1 leading-tight">
            <h1 className="truncate text-lg font-semibold tracking-tight">K-connect · {title}</h1>
            {name && <p className="truncate text-sm text-muted">{t("cond.hello", { name })}</p>}
          </div>
          <ThemeToggle className="bg-card" />
        </header>
        {children}
      </main>
    </div>
  );
}

/** Sign in once with a code; tells the caller who signed in. */
export function CodeSignIn({ intro, onSignedIn }: { intro: string; onSignedIn: (token: string, me: { name: string; role: Role; park: string | null }) => void }) {
  const t = useT();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const signIn = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await rpc<RpcResult>("kc_conductor_login", { p_code: code });
      if (r.ok) {
        storage.set(TOKEN_KEY, String(r.token));
        onSignedIn(String(r.token), { name: String(r.name), role: (r.role as Role) ?? "driver", park: (r.park as string | null) ?? null });
      } else setMsg(r.error === "too_many_attempts" ? t("cond.tooMany") : t("cond.badCode"));
    } catch {
      setMsg(t("cond.error"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <p className="px-1 text-muted">{intro}</p>
      <div className="glass flex flex-col gap-3 rounded-[26px] p-5">
        <label className="flex flex-col gap-2">
          <span className="font-semibold">{t("cond.code")}</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && signIn()}
            placeholder="XXXX-XXXX"
            autoCapitalize="characters"
            autoComplete="one-time-code"
            className="h-14 rounded-2xl border border-card-line bg-card px-4 text-center text-2xl font-bold tracking-[0.2em] outline-none focus:ring-2 focus:ring-brand"
          />
          <span className="text-sm text-muted">{t("cond.codeHelp")}</span>
        </label>
        {msg && <p className="rounded-xl bg-demo-soft p-3 text-sm font-semibold text-demo">{msg}</p>}
        <button
          type="button"
          disabled={busy || code.replace(/[^A-Z0-9]/g, "").length < 8}
          onClick={signIn}
          className="h-14 rounded-2xl bg-brand text-lg font-bold text-brand-ink disabled:opacity-50"
        >
          {t("cond.signIn")}
        </button>
      </div>
      <div className="mt-auto pt-6">
        <LanguagePicker />
      </div>
    </>
  );
}

/** WhatsApp link that sends a new code (Kinyarwanda first, then English). */
export function codeWhatsApp(p: { name: string; code: string; phone: string | null; role: Role }): string {
  const site = typeof window !== "undefined" ? window.location.origin : "https://k-connect-sigma.vercel.app";
  const lines =
    p.role === "agent"
      ? [
          `Muraho ${p.name}! Kode yawe ya K-connect (umukozi wa gare) ni: ${p.code}`,
          `Fungura ${site}/agent, wandike kode rimwe gusa. Andika bisi uko zihaguruka kandi uvugurure ikibaho cya gare.`,
          "",
          `Hello ${p.name}! Your K-connect bus park agent code is: ${p.code}`,
          `Open ${site}/agent and enter the code once. Record buses as they leave and keep the park board up to date.`,
        ]
      : [
          `Muraho ${p.name}! Kode yawe ya K-connect (umushoferi) ni: ${p.code}`,
          `Fungura Location (GPS) na interineti, ufungure ${site}/driver, wandike kode rimwe gusa. Muri gare, mbere yo guhaguruka, kanda "Tangira urugendo" ushyire telefone ku cyuma cyayo. Ntukore kuri telefone utwaye.`,
          "",
          `Hello ${p.name}! Your K-connect driver code is: ${p.code}`,
          `Turn on Location (GPS) and mobile data, open ${site}/driver and enter the code once. At the bus park, before leaving, tap "Start trip" and put the phone in its holder. Never touch the phone while driving.`,
        ];
  const phone = (p.phone ?? "").replace(/[^\d]/g, "").replace(/^0/, "250");
  return `https://wa.me/${phone}?text=${encodeURIComponent(lines.join("\n"))}`;
}
