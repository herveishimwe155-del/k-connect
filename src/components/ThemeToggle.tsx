"use client";
// One tap between light and dark (Auto, following the phone, stays available in the settings).
// The switch cross-fades the whole screen, so the brightness never jumps.
import { useHydrated } from "@/lib/hydrated.ts";
import { reducedMotion } from "@/lib/spring.ts";
import { useApp, useT } from "@/lib/store.ts";
import { useDark } from "@/lib/theme.ts";
import { IconMoon, IconSun } from "./icons.tsx";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const t = useT();
  const dark = useDark();
  const set = useApp((s) => s.set);
  const hydrated = useHydrated();
  const flip = () => {
    const next = dark ? "light" : "dark";
    const apply = () => {
      document.documentElement.setAttribute("data-theme", next);
      set({ theme: next, themeChosen: true });
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !reducedMotion()) doc.startViewTransition(apply);
    else apply();
  };
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={t("theme.toggle")}
      title={t("theme.toggle")}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-card-hover ${className}`}
    >
      {/* the icon shows what you switch to */}
      {hydrated && (dark ? <IconSun size={20} /> : <IconMoon size={20} />)}
    </button>
  );
}
