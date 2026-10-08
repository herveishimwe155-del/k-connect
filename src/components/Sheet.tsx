"use client";
// Bottom sheet on phones (drag between peek / half / full), a glass panel on the right on wider screens.
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

type Snap = "peek" | "half" | "full";
const FRACTION: Record<Snap, number> = { peek: 0.3, half: 0.55, full: 0.92 };

export function useIsWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/** Width of the right-hand panel plus its margin (wider screens). */
export const PANEL_W = 424;

export default function Sheet({ children, onInsets }: { children: ReactNode; onInsets: (i: { bottom: number; right: number }) => void }) {
  const wide = useIsWide();
  const pathname = usePathname();
  const [snap, setSnap] = useState<Snap>(() => (pathname === "/map" ? "peek" : "half"));
  const [seenPath, setSeenPath] = useState(pathname);
  const [dragH, setDragH] = useState<number | null>(null);
  const [vh, setVh] = useState(800);
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    on();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);

  // new page → half height (adjusted during render, not in an effect), scrolled to the top
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setSnap(pathname === "/map" ? "peek" : "half");
  }
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const height = dragH ?? Math.round(vh * FRACTION[snap]);

  useLayoutEffect(() => {
    onInsets(wide ? { bottom: 0, right: PANEL_W } : { bottom: Math.min(height, vh * 0.6), right: 0 });
  }, [wide, height, vh, onInsets]);

  const onDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, h: height, moved: false };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dy = drag.current.y - e.clientY;
    if (Math.abs(dy) > 4) drag.current.moved = true;
    setDragH(Math.max(vh * 0.18, Math.min(vh * 0.95, drag.current.h + dy)));
  };
  const onUp = () => {
    if (!drag.current) return;
    const d = drag.current;
    drag.current = null;
    if (!d.moved) {
      setSnap((s) => (s === "peek" ? "half" : s === "half" ? "full" : "half"));
      setDragH(null);
      return;
    }
    const h = dragH ?? d.h;
    const nearest = (Object.keys(FRACTION) as Snap[]).reduce((a, b) => (Math.abs(vh * FRACTION[b] - h) < Math.abs(vh * FRACTION[a] - h) ? b : a));
    setSnap(nearest);
    setDragH(null);
  };

  if (wide) {
    return (
      <aside className="glass rise absolute top-3 right-3 bottom-3 z-20 flex w-[400px] flex-col overflow-hidden rounded-[28px]">
        <div ref={scroller} className="no-scrollbar flex-1 overflow-y-auto px-4 pt-4 pb-6">
          {children}
        </div>
      </aside>
    );
  }

  return (
    <section
      className="glass-strong absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[28px] border-b-0"
      style={{ height, transition: dragH == null ? "height 220ms cubic-bezier(.2,.8,.2,1)" : "none" }}
    >
      <div
        className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="button"
        aria-label="Resize panel"
      >
        <span className="h-1.5 w-10 rounded-full bg-faint/50" />
      </div>
      <div ref={scroller} className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(env(safe-area-inset-bottom),16px)]">
        {children}
      </div>
    </section>
  );
}
