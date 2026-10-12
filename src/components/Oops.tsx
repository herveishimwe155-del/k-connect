"use client";
// The page riders see when a link is wrong (404) or a screen breaks: in their language, with the ways
// back to the buses right there.
import Link from "next/link";
import { useT } from "@/lib/store.ts";
import BrandMark from "./BrandMark.tsx";

export default function Oops({ kind, onRetry }: { kind: "notFound" | "error"; onRetry?: () => void }) {
  const t = useT();
  const link = "flex h-12 items-center justify-center rounded-2xl bg-card px-4 text-[15px] font-semibold hover:bg-card-hover";
  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <div className="panel rise w-full max-w-sm rounded-[24px] p-7 text-center">
        <BrandMark size={52} className="mx-auto" />
        {kind === "notFound" && <div className="mt-5 text-5xl font-semibold tracking-[-0.04em] text-faint tabular">404</div>}
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-balance">
          {t(kind === "notFound" ? "oops.notFound" : "oops.error")}
        </h1>
        <p className="mt-2 text-[15px] text-pretty text-muted">{t(kind === "notFound" ? "oops.notFoundBody" : "oops.errorBody")}</p>
        <div className="mt-6 flex flex-col gap-2">
          {onRetry && (
            <button type="button" onClick={onRetry} className="h-12 rounded-2xl bg-brand px-4 text-[15px] font-semibold text-brand-ink">
              {t("oops.retry")}
            </button>
          )}
          <Link href="/map" className={onRetry ? link : `${link} bg-brand! text-brand-ink hover:opacity-90`}>
            {t("start.map")}
          </Link>
          <Link href="/go" className={link}>
            {t("plan.whereTo")}
          </Link>
          <Link href="/" className="mt-1 text-sm font-semibold text-muted hover:text-text">
            {t("oops.home")}
          </Link>
        </div>
      </div>
    </main>
  );
}
