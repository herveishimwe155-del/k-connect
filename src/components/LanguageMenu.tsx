"use client";
// Choosing the language: a small button showing the current one, which opens K-connect's own menu
// (not the phone's built-in dropdown, which looked out of place, especially in dark mode). Each
// language is written in its own words, with a tick on the current one.
import { useEffect, useRef, useState } from "react";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/index.ts";
import { useApp, useLocale } from "@/lib/store.ts";
import { IconCheck, IconChevron, IconGlobe } from "./icons.tsx";

const SUB: Record<Locale, string> = { en: "English", rw: "Kinyarwanda", fr: "French", sw: "Swahili" };

export default function LanguageMenu({
  label,
  align = "right",
  className = "",
}: {
  label: string;
  align?: "left" | "right";
  className?: string;
}) {
  const locale = useLocale();
  const set = useApp((s) => s.set);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  // close when tapping elsewhere or pressing Escape
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    list.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const choose = (l: Locale) => {
    set({ locale: l });
    setOpen(false);
  };
  // arrow keys move between languages
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(list.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  };

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${LOCALE_NAMES[locale]}`}
        className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-muted hover:bg-card hover:text-text aria-expanded:bg-card aria-expanded:text-text"
      >
        <IconGlobe size={16} />
        {LOCALE_NAMES[locale]}
        <IconChevron size={12} className={`transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>
      {open && (
        <ul
          ref={list}
          role="listbox"
          aria-label={label}
          onKeyDown={onKey}
          className={`rise absolute top-[calc(100%+6px)] z-50 w-56 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-[var(--shadow)] ${align === "right" ? "right-0" : "left-0"}`}
        >
          {LOCALES.map((l) => {
            const on = l === locale;
            return (
              <li key={l}>
                <button
                  type="button"
                  role="option"
                  aria-selected={on}
                  lang={l}
                  onClick={() => choose(l)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left outline-none hover:bg-card focus-visible:bg-card ${on ? "text-brand" : "text-text"}`}
                >
                  <span
                    className={`flex h-7 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold uppercase ${on ? "bg-brand text-brand-ink" : "bg-card text-muted"}`}
                  >
                    {l}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold">{LOCALE_NAMES[l]}</span>
                    {SUB[l] !== LOCALE_NAMES[l] && <span className="block text-xs text-muted">{SUB[l]}</span>}
                  </span>
                  {on && <IconCheck size={18} className="shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
