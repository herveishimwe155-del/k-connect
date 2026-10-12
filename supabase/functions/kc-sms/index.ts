// Next buses by SMS. Africa's Talking forwards each text sent to K-connect's short code here
// (form fields: from, to, text, id, linkId, date); we read it with the same code as the app
// (./core is a copy of src/core, refreshed by scripts/sync-function-core.ts) and text back one SMS.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   SMS_WEBHOOK_KEY  required: the ?key= in the callback URL, so nobody else can make us send texts
//   AT_USERNAME, AT_API_KEY, AT_SHORTCODE  Africa's Talking account; until they are set, nothing is
//                                          sent and the reply is only returned (test mode)
// Limits: 10 texts per phone per hour, 30 per day, and a daily cap for everyone (settings.sms_daily_cap).
//
// Anyone may try the replies without sending anything: GET ?test=BISI%20Kimironko
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";
import { toVehicles, type LiveResponse } from "./core/live-feed.ts";
import { indexNetwork, type NetIndex } from "./core/network.ts";
import { parseSms, smsReply } from "./core/sms.ts";
import type { Network } from "./core/types.ts";

const SITE = "https://k-connect-sigma.vercel.app";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2 });
const KEY = Deno.env.get("SMS_WEBHOOK_KEY") ?? "";
const AT = { user: Deno.env.get("AT_USERNAME") ?? "", key: Deno.env.get("AT_API_KEY") ?? "", from: Deno.env.get("AT_SHORTCODE") ?? "" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });

let ix: NetIndex | null = null;
let ixAt = 0;
async function network(): Promise<NetIndex> {
  if (!ix || Date.now() - ixAt > 3600_000) {
    ix = indexNetwork((await (await fetch(`${SITE}/data/network.json`)).json()) as Network);
    ixAt = Date.now();
  }
  return ix;
}

/** The reply, from the same live snapshot the map uses (real and estimated buses only, never demo). */
async function answer(text: string) {
  const net = await network();
  const [{ v }] = await sql`select public.kc_live() as v`;
  const now = Date.now();
  const vehicles = toVehicles(net, v as LiveResponse, now);
  const q = parseSms(net, text);
  return { q, reply: smsReply(net, q, vehicles, now) };
}

async function hash(phone: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${KEY}:${phone.replace(/\D/g, "")}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function send(to: string, message: string, linkId?: string) {
  const body = new URLSearchParams({ username: AT.user, to, message });
  if (AT.from) body.set("from", AT.from);
  if (linkId) body.set("linkId", linkId);
  const res = await fetch("https://api.africastalking.com/version1/messaging", {
    method: "POST",
    headers: { apiKey: AT.key, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  return res.ok;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // try a reply without sending anything
  const test = url.searchParams.get("test");
  if (req.method === "GET" && test != null) {
    const { q, reply } = await answer(test.slice(0, 160));
    return json({ ok: true, reply, length: reply.length, connected: !!(AT.user && AT.key && KEY), understood: { lang: q.lang, route: q.route, place: q.place?.name ?? null } });
  }

  if (req.method !== "POST") return json({ ok: false, error: "post_only" }, 405);
  if (!KEY || url.searchParams.get("key") !== KEY) return json({ ok: false, error: "forbidden" }, 403);

  const form = await req.formData().catch(() => null);
  const from = String(form?.get("from") ?? "").trim();
  const text = String(form?.get("text") ?? "").slice(0, 160);
  const linkId = String(form?.get("linkId") ?? "") || undefined;
  if (!/^\+?\d{9,15}$/.test(from)) return json({ ok: false, error: "bad_sender" }, 400);

  const who = await hash(from);
  const [limits] = await sql`
    select
      (select count(*) from kconnect.sms_log where phone_hash = ${who} and created_at > now() - interval '1 hour')::int as hour,
      (select count(*) from kconnect.sms_log where phone_hash = ${who} and created_at > now() - interval '1 day')::int as day,
      (select count(*) from kconnect.sms_log where sent and created_at > now() - interval '1 day')::int as everyone,
      coalesce((select (value #>> '{}')::int from kconnect.settings where key = 'sms_daily_cap'), 300) as cap`;
  const { q, reply } = await answer(text);
  const allowed = limits.hour < 10 && limits.day < 30 && limits.everyone < limits.cap;
  const live = !!(AT.user && AT.key);
  const sent = allowed && live ? await send(from, reply, linkId).catch(() => false) : false;
  await sql`insert into kconnect.sms_log (phone_hash, query, found, sent)
            values (${who}, ${[q.route, q.place?.name].filter(Boolean).join(" ").slice(0, 80) || q.rest.slice(0, 80)}, ${!!q.place || !!q.route}, ${sent})`;
  await sql`delete from kconnect.sms_log where created_at < now() - interval '90 days'`;
  // Africa's Talking only needs a 200; the reply goes out as its own message
  return json({ ok: true, sent, testMode: !live, limited: !allowed, reply: live ? undefined : reply });
});
