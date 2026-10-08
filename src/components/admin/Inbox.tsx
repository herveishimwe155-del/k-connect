"use client";
import { useState } from "react";
import { ago, btnGhost, Panel, type Message, type Prefill } from "./shared.tsx";

const KIND: Record<Message["kind"], { label: string; cls: string }> = {
  rider: { label: "Rider", cls: "bg-surface-2 text-text" },
  conductor: { label: "Conductor", cls: "bg-live-soft text-live" },
  partner: { label: "Partner", cls: "bg-brand-soft text-brand" },
  other: { label: "Other", cls: "bg-surface-2 text-muted" },
};
const LANG: Record<string, string> = { en: "English", rw: "Kinyarwanda", fr: "French", sw: "Kiswahili" };

const phoneOf = (contact: string) => {
  const digits = contact.replace(/[^\d+]/g, "");
  return /^\+?\d{9,15}$/.test(digits) ? digits.replace(/^\+/, "").replace(/^0/, "250") : null;
};
const emailOf = (contact: string) => (/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(contact.trim()) ? contact.trim() : null);

export default function InboxPanel({
  messages,
  onAction,
  onMakeConductor,
}: {
  messages: Message[] | null;
  onAction: (action: "done" | "delete", args: Record<string, unknown>) => Promise<void>;
  onMakeConductor: (p: Prefill) => void;
}) {
  const [filter, setFilter] = useState<"new" | "all" | "done">("new");
  if (!messages) return <p className="text-muted">Loading messages…</p>;
  const shown = messages.filter((m) => (filter === "all" ? true : filter === "new" ? !m.done : m.done));
  const counts = { new: messages.filter((m) => !m.done).length, done: messages.filter((m) => m.done).length, all: messages.length };

  return (
    <Panel
      title="Inbox"
      sub="Messages from the website's contact form"
      right={
        <div className="flex gap-1 rounded-xl bg-surface-2 p-1">
          {(["new", "done", "all"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`h-8 rounded-lg px-3 text-sm font-semibold ${filter === f ? "bg-surface shadow-sm" : "text-muted"}`}
            >
              {f === "new" ? "New" : f === "done" ? "Handled" : "All"} <span className="tabular text-faint">{counts[f]}</span>
            </button>
          ))}
        </div>
      }
    >
      {shown.length === 0 && <p className="py-6 text-center text-sm text-muted">{filter === "new" ? "No new messages." : "Nothing here."}</p>}
      <ul className="divide-y divide-line">
        {shown.map((m) => {
          const phone = phoneOf(m.contact);
          const email = emailOf(m.contact);
          const greeting = m.locale === "rw" ? `Muraho ${m.name}, ` : m.locale === "fr" ? `Bonjour ${m.name}, ` : m.locale === "sw" ? `Habari ${m.name}, ` : `Hello ${m.name}, `;
          return (
            <li key={m.id} className={`py-4 ${m.done ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${KIND[m.kind].cls}`}>{KIND[m.kind].label}</span>
                <span className="font-bold">{m.name}</span>
                {m.org && <span className="text-muted">· {m.org}</span>}
                <span className="text-muted">· {m.contact}</span>
                <span className="ml-auto text-xs text-faint">
                  {ago(m.at)}
                  {m.locale && ` · ${LANG[m.locale] ?? m.locale}`}
                  {m.page && ` · from ${m.page}`}
                </span>
              </div>
              <p className="mt-2 text-[15px] whitespace-pre-wrap">{m.body}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {phone && (
                  <a className={`${btnGhost} inline-flex items-center`} href={`https://wa.me/${phone}?text=${encodeURIComponent(greeting)}`} target="_blank" rel="noreferrer">
                    Reply on WhatsApp
                  </a>
                )}
                {email && (
                  <a className={`${btnGhost} inline-flex items-center`} href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("K-connect")}`}>
                    Reply by email
                  </a>
                )}
                {m.kind === "conductor" && (
                  <button type="button" className={btnGhost} onClick={() => onMakeConductor({ name: m.name, phone: phone ? `0${phone.replace(/^250/, "")}` : "" })}>
                    Create conductor code
                  </button>
                )}
                <button type="button" className={btnGhost} onClick={() => onAction("done", { id: m.id, done: !m.done })}>
                  {m.done ? "Mark as new" : "Mark handled"}
                </button>
                <button
                  type="button"
                  className={`${btnGhost} text-danger`}
                  onClick={() => {
                    if (window.confirm(`Delete the message from ${m.name}? This cannot be undone.`)) void onAction("delete", { id: m.id });
                  }}
                >
                  Delete
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
