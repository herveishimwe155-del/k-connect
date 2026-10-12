// When something breaks on a rider's phone, the owner sees it under "System health" in the control centre.
// Only the page address (without anything after "?"), the error text and the browser name are sent:
// no location, no phone number, nothing that identifies the rider. At most 5 reports per visit.
import { rpc } from "./api.ts";

const sent = new Set<string>();
// noise from browsers and extensions, not from K-connect
const IGNORE = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /chrome-extension:|moz-extension:|safari-extension:/i,
  /AbortError|The user aborted/i,
  /Load failed|Failed to fetch|NetworkError/i,
];

function browser(): string {
  const ua = navigator.userAgent;
  const name = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Chrome\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Other";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad|iPod/.test(ua)
      ? "iOS"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS/.test(ua)
          ? "Mac"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return `${name}${os ? ` · ${os}` : ""}`;
}

export function reportError(kind: string, error: unknown) {
  if (process.env.NODE_ENV !== "production" || typeof window === "undefined") return;
  const e = error as { message?: string; digest?: string } | null;
  const message = String(e?.message ?? error ?? "").slice(0, 300) + (e?.digest ? ` (${e.digest})` : "");
  if (!message.trim() || IGNORE.some((r) => r.test(message)) || sent.has(message) || sent.size >= 5) return;
  sent.add(message);
  rpc(
    "kc_client_error",
    {
      p: {
        kind,
        message,
        page: location.pathname.slice(0, 120),
        ua: browser(),
      },
    },
    { keepalive: true },
  ).catch(() => {});
}

/** Listen for errors nobody caught. Returns a function that stops listening. */
export function startErrorReports() {
  const onError = (ev: ErrorEvent) => {
    // errors from scripts that aren't K-connect's (browser extensions, injected ads) are ignored
    if (ev.filename && !ev.filename.startsWith(location.origin)) return;
    reportError("error", ev.error ?? ev.message);
  };
  const onRejection = (ev: PromiseRejectionEvent) => reportError("promise", ev.reason);
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
