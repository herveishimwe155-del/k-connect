"use client";
// The frame of the rider's pages (Plan, My trips, Tickets): a slim top bar and a bottom tab bar within
// thumb's reach, like a phone app. The live map is the fourth tab, for riders who want it.
import Link from "next/link";
import type { ReactNode } from "react";
import { useNow } from "@/lib/fleet.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { useApp, useT } from "@/lib/store.ts";
import BrandMark from "../BrandMark.tsx";
import { IconBookmark, IconMap, IconSearch, IconTicket } from "../icons.tsx";
import ThemeToggle from "../ThemeToggle.tsx";

export type RiderTab = "plan" | "trips" | "tickets";

function TabBar({ active }: { active: RiderTab }) {
  const t = useT();
  const hydrated = useHydrated();
  const now = useNow(60000);
  const trips = useApp((s) => s.trips.filter((x) => x.at != null && x.at > now - 30 * 60000).length);
  const tickets = useApp((s) => s.tickets.filter((x) => x.at + 30 * 60000 > now).length);
  const items: { id: RiderTab | "map"; href: string; label: string; icon: ReactNode; badge?: number }[] = [
    { id: "plan", href: "/go", label: t("tab.plan"), icon: <IconSearch size={22} /> },
    { id: "trips", href: "/trips", label: t("tab.trips"), icon: <IconBookmark size={22} />, badge: hydrated ? trips : 0 },
    { id: "tickets", href: "/tickets", label: t("tab.tickets"), icon: <IconTicket size={22} />, badge: hydrated ? tickets : 0 },
    { id: "map", href: "/map", label: t("tab.map"), icon: <IconMap size={22} /> },
  ];
  return (
    <nav
      aria-label="K-connect"
      className="glass-strong fixed inset-x-0 bottom-0 z-30 border-t border-line pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-4">
        {items.map((it) => {
          const on = it.id === active;
          return (
            <li key={it.id}>
              <Link
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={`relative flex h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${on ? "text-brand" : "text-muted"}`}
              >
                <span className="relative">
                  {it.icon}
                  {!!it.badge && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[18px] rounded-full bg-brand px-1 text-center text-[11px] leading-[18px] font-bold text-brand-ink tabular">
                      {it.badge}
                    </span>
                  )}
                </span>
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export default function RiderShell({ active, children, top }: { active: RiderTab; children: ReactNode; top?: ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-[max(env(safe-area-inset-top),10px)] pb-[calc(76px+env(safe-area-inset-bottom))]">
        {top ?? (
          <header className="flex h-12 items-center gap-2">
            <Link href="/" aria-label="K-connect" className="flex items-center gap-2">
              <BrandMark size={32} />
              <span className="headline">K-connect</span>
            </Link>
            <ThemeToggle className="ml-auto h-10! w-10! text-muted" />
          </header>
        )}
        {children}
      </main>
      <TabBar active={active} />
    </div>
  );
}
