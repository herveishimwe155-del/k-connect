"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useSiteT } from "@/site/i18n/index.ts";
import BrandMark from "../BrandMark.tsx";
import LanguageMenu from "../LanguageMenu.tsx";
import ThemeToggle from "../ThemeToggle.tsx";
import { IconClose, IconMenu } from "../icons.tsx";

/** The website's language button (K-connect's own menu, in light and dark). */
export function LanguageSelect({ className = "", align = "right" }: { className?: string; align?: "left" | "right" }) {
  const { t } = useSiteT();
  return <LanguageMenu label={t("nav.language")} align={align} className={className} />;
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
    <header className="sticky top-0 z-40 border-b border-line bg-[var(--glass)] backdrop-blur-xl backdrop-saturate-[1.8]">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2" onClick={() => setOpen(false)}>
          <BrandMark size={30} />
          <span className="headline whitespace-nowrap">K-connect</span>
        </Link>
        <nav className="ml-6 hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`rounded-full px-3 py-1.5 text-sm transition-colors ${path === l.href ? "font-semibold text-text" : "text-muted hover:text-text"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5">
          <LanguageSelect className="hidden sm:inline-flex" />
          <ThemeToggle className="h-9! w-9! text-muted hover:text-text" />
          <Link
            href="/go"
            className="press ml-1 inline-flex h-8 items-center rounded-full bg-brand px-3.5 text-sm font-semibold text-brand-ink hover:brightness-110"
          >
            <span className="whitespace-nowrap sm:hidden">{t("nav.planShort")}</span>
            <span className="hidden whitespace-nowrap sm:inline">{t("nav.plan")}</span>
          </Link>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-card hover:text-text lg:hidden"
            aria-expanded={open}
            aria-label={t("nav.menu")}
          >
            {open ? <IconClose size={18} /> : <IconMenu size={18} />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="mx-auto max-w-6xl border-t border-line px-4 pt-1 pb-4 sm:px-6 lg:hidden">
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="headline block border-b border-line py-3.5 last-of-type:border-b-0">
              {l.label}
            </Link>
          ))}
          <LanguageSelect className="mt-2 inline-flex sm:hidden" align="left" />
        </nav>
      )}
    </header>
  );
}
