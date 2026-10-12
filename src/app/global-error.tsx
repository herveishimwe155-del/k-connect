"use client";
// Last resort, when even the app's frame fails to load. It can't use the app's styles or language
// setting, so it is plain and says it in Kinyarwanda and English.
import { useEffect } from "react";
import { reportError } from "@/lib/errors.ts";

export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => reportError("app", error), [error]);
  const button = {
    display: "block",
    width: "100%",
    height: 48,
    borderRadius: 16,
    fontSize: 15,
    fontWeight: 600,
    border: 0,
    cursor: "pointer",
  } as const;
  return (
    <html lang="rw">
      <head>
        <title>K-connect</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 16,
          background: "#f2f2f7",
          color: "#1c1c1e",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: 360,
            background: "#fff",
            borderRadius: 24,
            padding: 28,
            textAlign: "center",
            boxShadow: "0 1px 3px rgba(0,0,0,.08)",
          }}
        >
          <h1 style={{ fontSize: 22, margin: "0 0 4px" }}>Habaye ikibazo</h1>
          <p style={{ margin: 0, color: "#6e6e73", fontSize: 15 }}>Something went wrong</p>
          <p
            style={{
              margin: "16px 0 24px",
              color: "#6e6e73",
              fontSize: 14,
              lineHeight: 1.5,
            }}
          >
            Ongera ugerageze. · Please try again. The problem was reported.
          </p>
          <button type="button" onClick={() => retry()} style={{ ...button, background: "#0072bb", color: "#fff" }}>
            Ongera ugerageze · Try again
          </button>
          {/* a full page load, in case the app itself is what broke */}
          <a
            href="/map"
            style={{
              ...button,
              marginTop: 8,
              lineHeight: "48px",
              background: "#f2f2f7",
              color: "#1c1c1e",
              textDecoration: "none",
            }}
          >
            Ikarita · Live map
          </a>
        </main>
      </body>
    </html>
  );
}
