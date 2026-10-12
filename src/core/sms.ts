// Next buses by SMS, for people without a smartphone: read a rider's text ("BISI 302 Kimironko",
// "bus Remera") and answer in one short plain-text SMS. Shared by the server function that receives
// the texts and by the owner's tester in the control centre.
// Replies use plain ASCII only: one accent or arrow switches an SMS to a mode that holds 70
// characters instead of 160, which more than doubles the cost.
import { stopBoard, type BoardRow } from "./board.ts";
import type { NetIndex } from "./network.ts";
import type { Vehicle } from "./vehicles.ts";

export type SmsLang = "rw" | "en";
export interface SmsPlace {
  kind: "stop" | "park";
  id: string;
  name: string;
  /** stop indexes: every stop with this name (both sides of the road), or every stop in the park */
  stops: number[];
}
export interface SmsQuery {
  lang: SmsLang;
  route: string | null;
  place: SmsPlace | null;
  /** what was left once the keyword and the route number were taken out */
  rest: string;
}

/** Longest reply we send: one SMS. */
export const SMS_MAX = 160;

const RW_WORDS = new Set(["bisi", "imodoka", "gare", "icyapa", "ikurikiyeho", "iri", "he", "ryari"]);
const EN_WORDS = new Set(["bus", "buses", "next", "stop", "park", "when", "where"]);
const FILLER = new Set([...RW_WORDS, ...EN_WORDS, "kconnect", "k", "connect", "to", "at", "the", "from", "kuri", "ku", "kwa", "ya", "na", "i", "muri"]);

/** Lowercase, no accents, letters and digits only. */
export const normText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Plain ASCII for an SMS (keeps capitals and spaces). */
export const ascii = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[↔→]/g, "-")
    .replace(/[^\x20-\x7e\n]/g, "")
    .replace(/ {2,}/g, " ")
    .trim();

function findPlace(ix: NetIndex, q: string): SmsPlace | null {
  if (!q) return null;
  const words = q.split(" ");
  const score = (name: string) => {
    const n = normText(name);
    if (n === q) return 100;
    if (n.startsWith(q)) return 80;
    if (n.includes(q)) return 60;
    if (words.every((w) => n.includes(w))) return 50;
    return 0;
  };
  let best: SmsPlace | null = null;
  let bestScore = 0;
  for (const p of ix.net.parks) {
    const s = score(p.name) + 1; // a bus park wins a tie with a stop of the same name
    if (s > bestScore && s > 1) {
      bestScore = s;
      best = { kind: "park", id: p.id, name: p.name, stops: p.stops };
    }
  }
  ix.net.stops.forEach((st, i) => {
    const s = score(st.name);
    if (s > bestScore) {
      bestScore = s;
      best = { kind: "stop", id: st.id, name: st.name, stops: [i] };
    }
  });
  if (best && (best as SmsPlace).kind === "stop") {
    // the same stop name usually stands on both sides of the road: answer for both
    const b = best as SmsPlace;
    const n = normText(b.name);
    b.stops = ix.net.stops.flatMap((st, i) => (normText(st.name) === n ? [i] : []));
  }
  return best;
}

export function parseSms(ix: NetIndex, text: string): SmsQuery {
  const words = normText(text).split(" ").filter(Boolean);
  const lang: SmsLang = words.some((w) => EN_WORDS.has(w)) && !words.some((w) => RW_WORDS.has(w)) ? "en" : "rw";
  let route: string | null = null;
  const rest: string[] = [];
  for (const w of words) {
    if (!route && ix.routes.has(w.toUpperCase())) route = w.toUpperCase();
    else if (!FILLER.has(w)) rest.push(w);
  }
  const q = rest.join(" ");
  return { lang, route, place: findPlace(ix, q), rest: q };
}

const T = {
  rw: {
    help: "K-connect: andika BISI n'izina ry'icyapa cyangwa gare. Urugero: BISI Kimironko cyangwa BISI 302 Remera.",
    notFound: "K-connect: ntitwabonye '{q}'. Andika izina ry'icyapa cyangwa gare, urugero: BISI Kimironko.",
    noRoute: "K-connect: bisi {ref} ntinyura kuri {place}.",
    every: "buri {n}min",
    closed: "nta bisi ubu (05:00-23:00)",
    due: "irahageze",
    live: "Iminota nyayo; ~ ni igereranyo.",
    usual: "Nta bisi nyayo ubu.",
  },
  en: {
    help: "K-connect: text BUS and a stop or bus park name. Example: BUS Kimironko or BUS 302 Remera.",
    notFound: "K-connect: we couldn't find '{q}'. Text a stop or bus park name, e.g. BUS Kimironko.",
    noRoute: "K-connect: bus {ref} doesn't stop at {place}.",
    every: "every {n}min",
    closed: "no buses now (05:00-23:00)",
    due: "due",
    live: "Live minutes; ~ is estimated.",
    usual: "No live buses now.",
  },
} as const;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

/** One line per route and direction: the next buses with minutes, or how often it usually runs. */
function line(row: BoardRow, lang: SmsLang): string {
  const t = T[lang];
  const times = row.arrivals
    .slice(0, 2)
    .map((a) => (a.seconds < 60 ? t.due : `${a.vehicle.kind === "estimated" ? "~" : ""}${Math.floor(a.seconds / 60)}min`));
  const when = times.length ? times.join(", ") : row.headway ? fill(t.every, { n: row.headway }) : t.closed;
  return `${row.pattern.pattern.ref}>${ascii(row.pattern.pattern.to)}: ${when}`;
}

/** Rows for a place: every route and direction that can be boarded there, soonest first. */
function placeRows(ix: NetIndex, place: SmsPlace, vehicles: Vehicle[], now: number): BoardRow[] {
  const best = new Map<string, BoardRow>();
  for (const s of place.stops) {
    for (const row of stopBoard(ix, s, vehicles, now)) {
      const prev = best.get(row.pattern.pattern.id);
      const soon = row.arrivals[0]?.seconds ?? Infinity;
      if (!prev || soon < (prev.arrivals[0]?.seconds ?? Infinity)) best.set(row.pattern.pattern.id, row);
    }
  }
  return [...best.values()].sort((a, b) => {
    const as = a.arrivals[0]?.seconds ?? Infinity;
    const bs = b.arrivals[0]?.seconds ?? Infinity;
    return as !== bs ? as - bs : a.pattern.pattern.ref.localeCompare(b.pattern.pattern.ref, "en", { numeric: true });
  });
}

/** The reply to a text. `vehicles` are only the buses allowed to give minutes (live and estimated). */
export function smsReply(ix: NetIndex, q: SmsQuery, vehicles: Vehicle[], now: number): string {
  const t = T[q.lang];
  if (!q.place) {
    if (!q.rest && !q.route) return t.help;
    if (!q.rest && q.route) {
      // just a route number: how often it runs and where to text for minutes
      const r = ix.routes.get(q.route)!;
      const rows = ix.patternList
        .filter((g) => g.pattern.ref === q.route)
        .map((g) => placeRows(ix, { kind: "stop", id: "", name: "", stops: [g.pattern.stops[0]] }, vehicles, now).find((row) => row.pattern === g))
        .filter((x): x is BoardRow => !!x);
      return fit([`K-connect ${q.route} ${ascii(r.name)}`, ...rows.map((row) => line(row, q.lang))], t.help.replace(/^K-connect: /, ""));
    }
    return fill(t.notFound, { q: ascii(q.rest).slice(0, 30) });
  }
  let rows = placeRows(ix, q.place, vehicles, now);
  if (q.route) {
    rows = rows.filter((r) => r.pattern.pattern.ref === q.route);
    if (!rows.length) return fill(t.noRoute, { ref: q.route, place: ascii(q.place.name) });
  }
  const anyLive = rows.some((r) => r.arrivals.length);
  return fit([`K-connect ${ascii(q.place.name)}`, ...rows.map((r) => line(r, q.lang))], anyLive ? t.live : t.usual);
}

/** As many lines as fit in one SMS, with the footer if it still fits. */
function fit(lines: string[], footer: string): string {
  const out: string[] = [lines[0].slice(0, SMS_MAX)];
  for (const l of lines.slice(1)) {
    if ([...out, l].join("\n").length > SMS_MAX) break;
    out.push(l);
  }
  const withFooter = [...out, footer].join("\n");
  return withFooter.length <= SMS_MAX ? withFooter : out.join("\n");
}
