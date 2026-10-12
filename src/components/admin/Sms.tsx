"use client";
// Next buses by SMS: try a text and see the exact reply, see how much it is used, set the daily cap,
// and the steps to connect an SMS account (Africa's Talking).
import { useState } from "react";
import { SUPABASE_URL, type RpcResult } from "@/lib/api.ts";
import { Panel, btn, btnGhost, fmtInt, input } from "./shared.tsx";

export interface SmsStatus {
  cap: number;
  today: { received: number; sent: number; phones: number; notFound: number };
  week: { received: number; sent: number; phones: number };
  top: { q: string; n: number }[];
}

const EXAMPLES = ["BISI Kimironko", "BISI 302 Remera", "BUS Nyabugogo", "BISI 305"];

export default function SmsPanel({ status, call, reload }: { status: SmsStatus | null; call: (fn: string, args: Record<string, unknown>) => Promise<RpcResult>; reload: () => Promise<void> }) {
  const [text, setText] = useState(EXAMPLES[0]);
  const [reply, setReply] = useState<{ text: string; length: number } | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [cap, setCap] = useState("");

  const tryIt = async (t = text) => {
    setBusy(true);
    try {
      const r = await (await fetch(`${SUPABASE_URL}/functions/v1/kc-sms?test=${encodeURIComponent(t)}`)).json();
      setReply({ text: r.reply, length: r.length });
      setConnected(!!r.connected);
    } catch {
      setReply({ text: "Could not reach the SMS service. Try again.", length: 0 });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Next buses by SMS"
        sub="People with basic phones text a stop or bus park and get the next buses back in one SMS (Kinyarwanda or English)."
        right={
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${connected ? "bg-live-soft text-live" : "bg-demo-soft text-demo"}`}>
            {connected ? "Connected" : connected === false ? "Not connected yet" : "Status: try a text"}
          </span>
        }
      >
        <div className="flex flex-wrap gap-2">
          <input className={`${input} min-w-0 flex-1`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && tryIt()} aria-label="Text to try" />
          <button type="button" className={btn} disabled={busy || !text.trim()} onClick={() => tryIt()}>
            Try it
          </button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <button
              key={e}
              type="button"
              className={btnGhost}
              onClick={() => {
                setText(e);
                tryIt(e);
              }}
            >
              {e}
            </button>
          ))}
        </div>
        {reply && (
          <div className="mt-4 max-w-sm">
            <div className="rounded-2xl rounded-bl-md bg-card px-4 py-3 font-mono text-sm whitespace-pre-wrap">{reply.text}</div>
            <p className="mt-1 text-xs text-muted">{reply.length} of 160 characters · one SMS</p>
          </div>
        )}
        <p className="mt-4 text-sm text-muted">
          Riders write <b>BISI</b> (Kinyarwanda) or <b>BUS</b> (English), then a stop or bus park name, and a route number if they want only that route. The reply
          uses the same live and estimated buses as the map; otherwise it says how often each route usually comes.
        </p>
      </Panel>

      <Panel title="Use" sub="Texts received and replies sent. Phone numbers are never stored, only a scrambled code to apply the limits.">
        {!status ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(
                [
                  ["Texts today", status.today.received],
                  ["Replies sent today", status.today.sent],
                  ["Phones today", status.today.phones],
                  ["Texts this week", status.week.received],
                ] as const
              ).map(([label, n]) => (
                <div key={label} className="rounded-2xl bg-card p-3">
                  <div className="text-xs font-semibold text-muted">{label}</div>
                  <div className="mt-1 text-2xl font-semibold tabular">{fmtInt(n)}</div>
                </div>
              ))}
            </div>
            {status.top.length > 0 && <p className="mt-3 text-sm text-muted">Most asked this week: {status.top.map((t) => `${t.q} (${t.n})`).join(", ")}.</p>}
            <div className="mt-4 flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Most replies per day (cost limit)
                <input className={`${input} w-32`} inputMode="numeric" placeholder={String(status.cap)} value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, ""))} />
              </label>
              <button
                type="button"
                className={btnGhost}
                disabled={!cap}
                onClick={async () => {
                  await call("kc_admin_sms", { p_action: "set_cap", p_args: { cap: Number(cap) } });
                  setCap("");
                  await reload();
                }}
              >
                Save
              </button>
              <span className="pb-2 text-sm text-muted">Now: {fmtInt(status.cap)} a day. Each person can also get at most 10 replies an hour and 30 a day.</span>
            </div>
          </>
        )}
      </Panel>

      <Panel title="How to switch it on" sub="Everything on K-connect's side is ready. Only an SMS account is missing.">
        <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
          <li>
            Open an account at <b>Africa&apos;s Talking</b> (africastalking.com) for Rwanda, and top it up with a little credit.
          </li>
          <li>
            Ask them for a <b>shared short code with a keyword</b> for K-connect (for example the keywords BISI and BUS). This is the cheap option: roughly RWF
            13,000 a month on MTN and RWF 35,000 on Airtel, plus a few francs per text. Ask them to confirm today&apos;s prices.
          </li>
          <li>
            When they ask for a <b>callback address</b>, tell me: I will give you the exact link to paste (it contains a private key, so it is not written here).
          </li>
          <li>
            Give me your Africa&apos;s Talking <b>username, API key and short code</b> by putting them in a text file on your computer (like the passcode file), not
            in chat. I will connect them, send a test text, and this page will show <b>Connected</b>.
          </li>
        </ol>
      </Panel>
    </div>
  );
}
