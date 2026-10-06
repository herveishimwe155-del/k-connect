// K-connect arrival alerts. Called every 30 s by pg_cron (only while alerts are pending) and once
// by the app right after subscribing (to send a confirmation). Uses the same arrival-time code as
// the app (./core is a copy of src/core, refreshed by scripts/sync-function-core.ts).
import postgres from "https://deno.land/x/postgresjs@v3.4.5/mod.js";
import { etaSeconds } from "./core/eta.ts";
import { pointAt } from "./core/geo.ts";
import { indexNetwork, type NetIndex } from "./core/network.ts";
import type { Network } from "./core/types.ts";
import type { Vehicle } from "./core/vehicles.ts";
import { generateVapidKeys, sendPush, type VapidKeys } from "./core/webpush.ts";

const SITE = "https://k-connect-sigma.vercel.app";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 2 });

const TEXT: Record<string, { soon: string; due: string; set: string }> = {
  en: {
    soon: "Your {ref} to {to} is {min} min from {stop}.",
    due: "Your {ref} to {to} is arriving at {stop} now.",
    set: "Alert on: we'll tell you when a live {ref} is {min} min from {stop}.",
  },
  rw: {
    soon: "Bisi {ref} ijya {to} isigaje iminota {min} ngo igere {stop}.",
    due: "Bisi {ref} ijya {to} irahageze kuri {stop}.",
    set: "Byemejwe: tuzakubwira iyo bisi {ref} nyayo isigaje iminota {min} ngo igere {stop}.",
  },
  fr: {
    soon: "Votre {ref} vers {to} est à {min} min de {stop}.",
    due: "Votre {ref} vers {to} arrive à {stop}.",
    set: "Alerte activée : nous vous préviendrons quand un {ref} en direct sera à {min} min de {stop}.",
  },
  sw: {
    soon: "Basi lako {ref} kwenda {to} liko dakika {min} kutoka {stop}.",
    due: "Basi lako {ref} kwenda {to} linafika {stop} sasa.",
    set: "Tahadhari imewekwa: tutakujulisha basi la {ref} likiwa dakika {min} kutoka {stop}.",
  },
};
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

let ix: NetIndex | null = null;
let ixAt = 0;
async function network(): Promise<NetIndex> {
  if (!ix || Date.now() - ixAt > 3600_000) {
    ix = indexNetwork((await (await fetch(`${SITE}/data/network.json`)).json()) as Network);
    ixAt = Date.now();
  }
  return ix;
}

async function vapid(): Promise<VapidKeys> {
  const rows = await sql`select value from kconnect.settings where key = 'vapid'`;
  if (rows.length) return rows[0].value as VapidKeys;
  const keys = await generateVapidKeys();
  await sql`insert into kconnect.settings (key, value) values ('vapid', ${sql.json(keys as never)}) on conflict (key) do nothing`;
  return (await sql`select value from kconnect.settings where key = 'vapid'`)[0].value as VapidKeys;
}

interface Sub {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  pattern_id: string;
  stop_k: number;
  minutes: number;
  lang: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization" } });
  }
  const cors = { "Access-Control-Allow-Origin": "*" };
  const body = (await req.json().catch(() => ({}))) as { init?: boolean; confirm?: number; endpoint?: string };
  const keys = await vapid();
  if (body.init) return json({ publicKey: keys.publicKey });

  // confirmation right after subscribing (once per subscription)
  if (body.confirm && body.endpoint) {
    const [s] = (await sql`select * from kconnect.push_subs where id = ${body.confirm} and endpoint = ${body.endpoint} and confirmed_at is null`) as unknown as Sub[];
    if (!s) return new Response(JSON.stringify({ ok: false }), { status: 404, headers: { ...cors, "Content-Type": "application/json" } });
    const net = await network();
    const g = net.patterns.get(s.pattern_id)!;
    const stop = net.net.stops[g.pattern.stops[s.stop_k]];
    const tx = TEXT[s.lang] ?? TEXT.en;
    const status = await sendPush(
      s,
      { title: `K-connect · ${g.pattern.ref} → ${g.pattern.to}`, body: fill(tx.set, { ref: g.pattern.ref, min: s.minutes, stop: stop.name }), url: `/stop/${stop.id}`, tag: `kc-set-${s.id}` },
      keys,
      SITE,
    );
    await sql`update kconnect.push_subs set confirmed_at = now(), last_status = ${status} where id = ${s.id}`;
    return new Response(JSON.stringify({ ok: status < 300, status }), { headers: { ...cors, "Content-Type": "application/json" } });
  }

  // regular check
  await sql`delete from kconnect.push_subs where expires_at < now() - interval '1 day'`;
  const subs = (await sql`select * from kconnect.push_subs where sent_at is null and expires_at > now()`) as unknown as Sub[];
  if (!subs.length) return json({ checked: 0, sent: 0 });
  const net = await network();
  const trips = await sql`
    select id, pattern_id, along, coalesce(speed, 0) as speed, (extract(epoch from last_ping_at) * 1000)::float8 as updated, source
    from kconnect.trips
    where ended_at is null and along is not null and not off_route and last_ping_at > now() - interval '2 minutes'`;
  const now = Date.now();
  const vehicles: Vehicle[] = [];
  for (const t of trips) {
    const g = net.patterns.get(t.pattern_id);
    if (!g) continue;
    const at = pointAt(g.line, g.cum, t.along);
    vehicles.push({
      id: t.id,
      kind: "live",
      source: t.source,
      patternId: t.pattern_id,
      ref: g.pattern.ref,
      along: t.along,
      pos: at.pos,
      heading: at.heading,
      speed: t.speed,
      updatedAt: t.updated,
      status: t.speed < 0.7 ? "atStop" : "moving",
    });
  }
  let sent = 0;
  for (const s of subs) {
    const g = net.patterns.get(s.pattern_id);
    if (!g) continue;
    let best: number | null = null;
    for (const v of vehicles) {
      if (v.patternId !== s.pattern_id) continue;
      const e = etaSeconds(v, g, s.stop_k, now);
      if (e != null && (best == null || e < best)) best = e;
    }
    if (best == null || best > s.minutes * 60) continue;
    const stop = net.net.stops[g.pattern.stops[s.stop_k]];
    const tx = TEXT[s.lang] ?? TEXT.en;
    const min = Math.round(best / 60);
    const status = await sendPush(
      s,
      {
        title: `${g.pattern.ref} → ${g.pattern.to}`,
        body: fill(min < 1 ? tx.due : tx.soon, { ref: g.pattern.ref, to: g.pattern.to, min, stop: stop.name }),
        url: `/stop/${stop.id}`,
        tag: `kc-${s.id}`,
      },
      keys,
      SITE,
    );
    if (status === 404 || status === 410) await sql`delete from kconnect.push_subs where id = ${s.id}`;
    else await sql`update kconnect.push_subs set sent_at = now(), last_status = ${status} where id = ${s.id}`;
    sent++;
  }
  return json({ checked: subs.length, sent });
});
