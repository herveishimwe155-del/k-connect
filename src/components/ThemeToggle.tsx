"use client";
// One tap between light and dark (Auto, following the phone, stays available in the settings).
import { useHydrated } from "@/lib/hydrated.ts";
import { useApp, useT } from "@/lib/store.ts";
import { useDark } from "@/lib/theme.ts";
import { IconMoon, IconSun } from "./icons.tsx";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  const t = useT();
  const dark = useDark();
  const set = useApp((s) => s.set);
  const hydrated = useHydrated();
  return (
    <button
      type="button"
      onClick={() => set({ theme: dark ? "light" : "dark" })}
      aria-label={t("theme.toggle")}
      title={t("theme.toggle")}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition hover:bg-card-hover ${className}`}
    >
      {/* the icon shows what you switch to */}
      {hydrated && (dark ? <IconSun size={20} /> : <IconMoon size={20} />)}
    </button>
  );
}
