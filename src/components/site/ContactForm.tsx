"use client";
import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { rpc, type RpcResult } from "@/lib/api.ts";
import { useSiteT, type SiteKey } from "@/site/i18n/index.ts";
import { IconCheck } from "../icons.tsx";

export type ContactKind = "rider" | "conductor" | "partner" | "other";
const KINDS: ContactKind[] = ["rider", "conductor", "partner", "other"];

const field =
  "w-full rounded-xl border border-line bg-surface px-3.5 py-3 text-base outline-none transition-shadow placeholder:text-faint focus:border-brand focus:ring-4 focus:ring-brand/15";

/** Contact form: messages go to the owner's inbox in the control centre. */
export default function ContactForm({ kind: initialKind = "rider" }: { kind?: ContactKind }) {
  const { t, locale } = useSiteT();
  const page = usePathname();
  const [kind, setKind] = useState<ContactKind>(initialKind);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<SiteKey | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    if (!data.name?.trim() || (data.contact?.trim().length ?? 0) < 3 || !data.message?.trim()) {
      setError("contact.required");
      return;
    }
    setError(null);
    setState("sending");
    try {
      const res = await rpc<RpcResult>("kc_contact", { p: { ...data, kind, locale, page } });
      if (res.ok) {
        setState("sent");
        form.reset();
        return;
      }
      setError(res.error === "too_many" ? "contact.tooMany" : res.error === "missing" ? "contact.required" : "contact.error");
    } catch {
      setError("contact.error");
    }
    setState("idle");
  }

  if (state === "sent") {
    return (
      <div className="rounded-3xl border border-live/30 bg-live-soft p-6 text-center" role="status">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-live text-white">
          <IconCheck size={26} />
        </span>
        <p className="mt-3 text-lg font-bold">{t("contact.sent")}</p>
        <button type="button" onClick={() => setState("idle")} className="mt-3 text-sm font-semibold text-brand underline">
          {t("contact.another")}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl border border-line bg-surface p-5 shadow-sheet sm:p-7" noValidate>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-muted">{t("contact.as")}</legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              aria-pressed={kind === k}
              className={`h-10 rounded-full border px-4 text-sm font-semibold transition-colors ${
                kind === k ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface hover:bg-surface-2"
              }`}
            >
              {t(`contact.kind.${k}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">{t("contact.name")}</span>
          <input name="name" autoComplete="name" maxLength={120} className={field} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">{t("contact.contact")}</span>
          <input name="contact" autoComplete="tel" maxLength={160} className={field} />
        </label>
      </div>
      {kind === "partner" && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">{t("contact.org")}</span>
          <input name="org" autoComplete="organization" maxLength={160} className={field} />
        </label>
      )}
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold">{t("contact.message")}</span>
        <textarea name="message" rows={4} maxLength={4000} className={`${field} resize-y`} />
      </label>
      {/* honeypot: hidden from people, bots fill it in */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      {error && (
        <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-semibold text-danger" role="alert">
          {t(error)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-faint">{t("contact.privacy")}</p>
        <button
          type="submit"
          disabled={state === "sending"}
          className="inline-flex h-12 items-center justify-center rounded-full bg-brand px-7 text-base font-bold text-brand-ink transition hover:brightness-110 disabled:opacity-60"
        >
          {state === "sending" ? t("contact.sending") : t("contact.send")}
        </button>
      </div>
    </form>
  );
}
