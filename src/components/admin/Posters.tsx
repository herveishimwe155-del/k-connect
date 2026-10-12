"use client";
// Printable A4 posters for stops and bus parks: a QR code that opens that place's live board,
// in Kinyarwanda and English. Pick the places, check the preview, then print (or save as PDF).
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { NetIndex } from "@/core/network.ts";
import { useApp } from "@/lib/store.ts";
import { SITE_URL } from "@/site/url.ts";
import BrandMark from "../BrandMark.tsx";
import { IconClose } from "../icons.tsx";
import { Panel, btn, btnGhost, input } from "./shared.tsx";

interface Place {
  kind: "stop" | "park";
  id: string;
  name: string;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Routes that serve a place, as "302 → CBD" (each direction once). */
function routesAt(ix: NetIndex, p: Place) {
  const stopIdx = p.kind === "stop" ? [ix.net.stops.findIndex((s) => s.id === p.id)] : (ix.net.parks.find((x) => x.id === p.id)?.stops ?? []);
  const seen = new Set<string>();
  return ix.patternList
    .filter((g) => g.pattern.stops.some((s, k) => stopIdx.includes(s) && k < g.pattern.stops.length - 1))
    .filter((g) => {
      const key = `${g.route.ref}-${g.pattern.to}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.route.ref.localeCompare(b.route.ref, undefined, { numeric: true }))
    .slice(0, 10);
}

function Poster({ ix, place }: { ix: NetIndex; place: Place }) {
  const url = `${SITE_URL}/${place.kind}/${place.id}`;
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let alive = true;
    QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#0e1a2a", light: "#ffffff" } }).then((s) => alive && setSvg(s));
    return () => {
      alive = false;
    };
  }, [url]);
  const routes = routesAt(ix, place);
  return (
    <article className="poster">
      <header className="poster-band">
        <BrandMark size={64} />
        <div>
          <div className="poster-brand">K-connect</div>
          <div className="poster-tag">Bisi ako kanya · Live buses</div>
        </div>
      </header>
      <h1 className="poster-q">
        Bisi ikurikiyeho iri he?
        <small>Where is the next bus?</small>
      </h1>
      <p className="poster-kind">{place.kind === "stop" ? "Icyapa · Bus stop" : "Gare · Bus park"}</p>
      <h2 className="poster-name">{place.name}</h2>
      <div className="poster-qr" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="poster-scan">
        Sikana ukoresheje kamera ya telefone yawe
        <small>Scan with your phone camera</small>
      </p>
      <p className="poster-free">Ni ubuntu · Nta porogaramu ukeneye — Free · No app needed</p>
      {routes.length > 0 && (
        <ul className="poster-routes">
          {routes.map((g) => (
            <li key={`${g.route.ref}-${g.pattern.to}`}>
              <span style={{ background: g.route.color }}>{g.route.ref}</span> → {g.pattern.to}
            </li>
          ))}
        </ul>
      )}
      <footer className="poster-foot">
        <span>{url.replace(/^https?:\/\//, "")}</span>
        <span>Ikinyarwanda · English · Français · Kiswahili</span>
      </footer>
    </article>
  );
}

export default function PostersPanel() {
  const ix = useApp((s) => s.net);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Place[]>([]);

  const results = useMemo(() => {
    if (!ix || q.trim().length < 2) return [];
    const nq = norm(q.trim());
    const parks: Place[] = ix.net.parks.filter((p) => norm(p.name).includes(nq)).map((p) => ({ kind: "park", id: p.id, name: p.name }));
    const seen = new Set<string>();
    const stops: Place[] = ix.net.stops
      .filter((s) => norm(s.name).includes(nq))
      .filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)))
      .map((s) => ({ kind: "stop", id: s.id, name: s.name }));
    return [...parks, ...stops].slice(0, 12);
  }, [ix, q]);

  if (!ix) return <p className="text-muted">Loading the bus network…</p>;
  const add = (p: Place) => setPicked((l) => (l.some((x) => x.kind === p.kind && x.id === p.id) ? l : [...l, p]));

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Posters for stops and bus parks"
        sub="Each poster has a QR code that opens that place's live board. Print them on A4 (or save as PDF) and put them up at the stop or bus park."
      >
        <input className={`${input} w-full`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a stop or bus park name, e.g. Kimironko" aria-label="Find a stop or bus park" />
        {results.length > 0 && (
          <ul className="mt-2 divide-y divide-line overflow-hidden rounded-xl bg-card">
            {results.map((p) => (
              <li key={`${p.kind}-${p.id}`}>
                <button type="button" onClick={() => add(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-card-hover active:scale-100">
                  <span>
                    <span className="font-semibold">{p.name}</span> <span className="text-muted">· {p.kind === "stop" ? "stop" : "bus park"}</span>
                  </span>
                  <span className="font-semibold text-brand">Add</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {picked.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {picked.map((p) => (
              <span key={`${p.kind}-${p.id}`} className="inline-flex items-center gap-1 rounded-full bg-card py-1 pr-1 pl-3 text-sm font-semibold">
                {p.name}
                <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPicked((l) => l.filter((x) => x !== p))} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-card-hover">
                  <IconClose size={14} />
                </button>
              </span>
            ))}
            <button type="button" className={`${btn} ml-auto`} onClick={() => window.print()}>
              Print {picked.length} poster{picked.length > 1 ? "s" : ""}
            </button>
          </div>
        )}
      </Panel>

      {picked.length > 0 && (
        <Panel title="Preview" sub="How the first poster will look on paper.">
          <div className="poster-preview">
            <Poster ix={ix} place={picked[0]} />
          </div>
        </Panel>
      )}

      <Panel title="Instruction sheets" sub="One page each, in Kinyarwanda and English, to print or send by WhatsApp.">
        <div className="flex flex-wrap gap-2">
          <a className={`${btnGhost} inline-flex items-center`} href="/site/k-connect-driver-sheet.pdf" download>
            Driver sheet (PDF)
          </a>
          <a className={`${btnGhost} inline-flex items-center`} href="/site/k-connect-agent-sheet.pdf" download>
            Bus park agent sheet (PDF)
          </a>
        </div>
      </Panel>

      {/* the full-size copies only show when printing (see globals.css) */}
      {picked.length > 0 &&
        createPortal(
          <div className="print-area">
            {picked.map((p) => (
              <Poster key={`${p.kind}-${p.id}`} ix={ix} place={p} />
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
