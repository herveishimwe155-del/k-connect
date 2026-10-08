"use client";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useApp, useT, type Focus } from "@/lib/store.ts";
import { IconBack } from "../icons.tsx";

/** Tell the map what this page is about (highlight + camera). */
export function useFocus(focus: Focus | null) {
  const set = useApp((s) => s.set);
  const key = JSON.stringify(focus);
  useEffect(() => {
    if (focus) set({ focus });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, set]);
}

export function SheetHeader({ icon, title, sub, right }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  const t = useT();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-10 -mx-4 mb-1 flex items-start gap-2 bg-surface px-4 pt-1 pb-3">
      <button
        type="button"
        onClick={() => (window.history.length > 1 ? router.back() : router.push("/map"))}
        aria-label={t("common.back")}
        className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-surface-2"
      >
        <IconBack />
      </button>
      {icon && <div className="mt-1 shrink-0">{icon}</div>}
      <div className="min-w-0 flex-1 pt-1">
        <h1 className="text-xl leading-tight font-extrabold break-words">{title}</h1>
        {sub && <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">{sub}</div>}
      </div>
      {right}
    </header>
  );
}

export function Loading() {
  const t = useT();
  return <p className="p-4 text-sm text-muted">{t("common.loading")}</p>;
}

export function NotFound() {
  const t = useT();
  return <p className="p-4 text-sm text-muted">{t("common.notFound")}</p>;
}
