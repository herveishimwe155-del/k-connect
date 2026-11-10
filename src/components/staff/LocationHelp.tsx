"use client";
// When the phone won't give K-connect its location: the steps to fix it for this phone's browser,
// and a "Try again" button. The page also notices by itself when location is allowed again.
import { useT } from "@/lib/store.ts";

type Browser = "samsung" | "chrome" | "iphone" | "other";

function whichBrowser(): Browser {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return "iphone";
  if (/SamsungBrowser/.test(ua)) return "samsung";
  if (/Android/.test(ua) && /Chrome\//.test(ua)) return "chrome";
  return "other";
}

export default function LocationHelp({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  const b = whichBrowser();
  const steps =
    b === "iphone"
      ? [t("loc.iphone1"), t("loc.iphone2"), t("loc.reload")]
      : b === "samsung"
        ? [t("loc.androidApp", { app: "Samsung Internet" }), t("loc.samsungSite"), t("loc.reload")]
        : b === "chrome"
          ? [t("loc.androidApp", { app: "Chrome" }), t("loc.chromeSite"), t("loc.reload")]
          : [t("loc.otherApp"), t("loc.otherSite"), t("loc.reload")];
  return (
    <section className="panel flex flex-col gap-3 rounded-2xl border-2 border-danger/50 p-4" role="alert">
      <p className="font-semibold text-danger">{t("loc.title")}</p>
      <p className="text-sm text-muted">{t("loc.why")}</p>
      <ol className="flex flex-col gap-2.5">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-[15px]">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-card text-xs font-bold">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onRetry} className="h-12 rounded-2xl bg-brand font-semibold text-brand-ink">
        {t("loc.retry")}
      </button>
    </section>
  );
}
