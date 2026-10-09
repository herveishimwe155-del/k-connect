"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/index.ts";
import { useApp } from "@/lib/store.ts";
import { useSiteT } from "@/site/i18n/index.ts";
import BrandMark from "../BrandMark.tsx";
import ThemeToggle from "../ThemeToggle.tsx";
import { IconClose, IconGlobe, IconMenu } from "../icons.tsx";

export function LanguageSelect({ className = "" }: { className?: string }) {
  const { t, locale } = useSiteT();
  const set = useApp((s) => s.set);
  return (
    <label className={`relative h-10 items-center gap-1.5 rounded-full border border-card-line bg-card pr-3 pl-3 text-sm font-semibold ${className}`}>
      <IconGlobe size={16} className="text-muted" />
      <span className="sr-only">{t("nav.language")}</span>
      <select
        value={locale}
        onChange={(e) => set({ locale: e.target.value as Locale })}
        className="cursor-pointer appearance-none bg-transparent pr-1 outline-none"
      >
        {LOCALES.map((l) => (
          <option key={l} value={l}>
            {LOCALE_NAMES[l]}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function SiteHeader() {
  const { t } = useSiteT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/#how", label: t("nav.how") },
    { href: "/drivers", label: t("nav.conductors") },
    { href: "/partners", label: t("nav.partners") },
    { href: "/#contact", label: t("nav.contact") },
  ];
  return (
    <header className="sticky top-0 z-40 px-3 pt-3">
      <div className="glass mx-auto flex h-16 max-w-6xl items-center gap-3 rounded-full pr-3 pl-3">
        <Link href="/" className="flex items-center gap-2.5" onClick={() => setOpen(false)}>
          <BrandMark size={36} />
          <span className="text-lg font-extrabold tracking-tight whitespace-nowrap">K-connect</span>
        </Link>
        <nav className="ml-6 hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-full px-3 py-2 text-sm font-semibold transition-colors hover:bg-card-hover ${path === l.href ? "text-brand" : "text-muted hover:text-text"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LanguageSelect className="hidden sm:inline-flex" />
          <ThemeToggle className="h-10 w-10 rounded-full border border-card-line bg-card" />
          <Link
            href="/map"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-bold text-brand-ink shadow-sm transition-transform hover:brightness-110 active:scale-[0.98]"
          >
            <span className="h-2 w-2 rounded-full bg-sun" />
            <span className="whitespace-nowrap sm:hidden">{t("nav.mapShort")}</span>
            <span className="hidden whitespace-nowrap sm:inline">{t("nav.open")}</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-card-line bg-card lg:hidden"
            aria-expanded={open}
            aria-label={t("nav.menu")}
          >
            {open ? <IconClose size={18} /> : <IconMenu size={18} />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="glass-strong rise mx-auto mt-2 max-w-6xl rounded-[26px] px-3 pt-2 pb-4 lg:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 text-base font-semibold hover:bg-card-hover">
              {l.label}
            </Link>
          ))}
          <LanguageSelect className="mt-2 inline-flex sm:hidden" />
        </nav>
      )}
    </header>
  );
}
