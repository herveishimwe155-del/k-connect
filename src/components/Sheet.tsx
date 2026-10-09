"use client";
// Bottom sheet on phones (peek / half / full), a floating panel on the right on wider screens.
// The sheet follows the finger 1:1 from where it was grabbed, keeps the flick's speed when let go,
// lands where the flick was heading, and resists softly past its top and bottom.
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Spring, VelocityTracker, project, rubberband } from "@/lib/spring.ts";

type Snap = "peek" | "half" | "full";
const FRACTION: Record<Snap, number> = { peek: 0.3, half: 0.55, full: 0.92 };
const ORDER: Snap[] = ["peek", "half", "full"];
const SETTLE = { damping: 1, response: 0.38 }; // no overshoot
const FLICK = { damping: 0.8, response: 0.3 }; // a little bounce, only after a flick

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

export default function Sheet({ children, onInsets, hidden = false }: { children: ReactNode; onInsets: (i: { bottom: number; right: number }) => void; hidden?: boolean }) {
  const wide = useIsWide();
  const pathname = usePathname();
  const [snap, setSnap] = useState<Snap>(() => (pathname === "/map" ? "peek" : "half"));
  const [seenPath, setSeenPath] = useState(pathname);
  const [vh, setVh] = useState(800);
  const el = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const spring = useRef<Spring | null>(null);
  const drag = useRef<{ y: number; h: number; moved: boolean } | null>(null);
  const tracker = useRef(new VelocityTracker());
  const insets = useRef(onInsets);
  useLayoutEffect(() => {
    insets.current = onInsets;
  });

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

  const heightOf = (s: Snap) => Math.round(vh * FRACTION[s]);

  // the spring writes the height straight to the page, so dragging never waits for React
  useLayoutEffect(() => {
    if (wide) {
      spring.current?.stop();
      spring.current = null;
      insets.current({ bottom: 0, right: PANEL_W });
      return;
    }
    const target = Math.round(vh * FRACTION[snap]);
    if (!spring.current) {
      spring.current = new Spring(
        target,
        (v) => {
          if (el.current) el.current.style.height = `${v}px`;
        },
        (v) => insets.current({ bottom: Math.min(v, vh * 0.6), right: 0 }),
      );
      spring.current.set(target);
      insets.current({ bottom: Math.min(target, vh * 0.6), right: 0 });
    } else if (!drag.current && spring.current.target !== target) {
      spring.current.to(target, SETTLE);
    }
  }, [wide, snap, vh]);

  useEffect(() => () => spring.current?.stop(), []);

  const nearest = (h: number) => ORDER.reduce((a, b) => (Math.abs(heightOf(b) - h) < Math.abs(heightOf(a) - h) ? b : a));

  const go = (s: Snap, velocity?: number) => {
    const flick = velocity !== undefined && Math.abs(velocity) > 400;
    spring.current?.to(heightOf(s), flick ? FLICK : SETTLE, velocity);
    setSnap(s);
  };

  const onDown = (e: React.PointerEvent) => {
    const sp = spring.current;
    if (!sp) return;
    sp.stop(); // catch it mid-flight, exactly where it is on screen
    drag.current = { y: e.clientY, h: sp.value, moved: false };
    tracker.current.reset();
    tracker.current.add(sp.value);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const sp = spring.current;
    if (!d || !sp) return;
    const dy = d.y - e.clientY;
    if (!d.moved && Math.abs(dy) < 8) return; // a small dead zone, so a tap stays a tap
    d.moved = true;
    const lo = heightOf("peek");
    const hi = heightOf("full");
    const raw = d.h + dy;
    const h = raw > hi ? hi + rubberband(raw - hi, vh) : raw < lo ? lo - rubberband(lo - raw, vh) : raw;
    sp.set(h);
    tracker.current.add(h);
  };
  const onUp = () => {
    const d = drag.current;
    const sp = spring.current;
    drag.current = null;
    if (!d || !sp) return;
    if (!d.moved) {
      go(snap === "peek" ? "half" : snap === "half" ? "full" : "half");
      return;
    }
    const v = tracker.current.velocity();
    go(nearest(sp.value + project(v)), v);
  };
  const onKey = (e: React.KeyboardEvent) => {
    const i = ORDER.indexOf(snap);
    if (e.key === "ArrowUp") go(ORDER[Math.min(2, i + 1)]);
    else if (e.key === "ArrowDown") go(ORDER[Math.max(0, i - 1)]);
    else if (e.key === "Enter" || e.key === " ") go(snap === "full" ? "half" : ORDER[i + 1]);
    else return;
    e.preventDefault();
  };

  if (wide) {
    return (
      <aside
        className={`glass rise absolute top-3 right-3 bottom-3 z-20 flex w-[400px] flex-col overflow-hidden rounded-[24px] transition-[translate,opacity] duration-500 ease-[var(--ease-out)] ${hidden ? "translate-x-[calc(100%+24px)] opacity-0" : ""}`}
        inert={hidden}
      >
        <div ref={scroller} className="no-scrollbar flex-1 overflow-y-auto px-4 pt-4 pb-6">
          {children}
        </div>
      </aside>
    );
  }

  return (
    <section
      ref={el}
      className={`glass-strong absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-[24px] border-b-0 will-change-[height] transition-[translate,opacity] duration-500 ease-[var(--ease-out)] ${hidden ? "translate-y-full" : ""}`}
      inert={hidden}
    >
      <div
        className="group flex h-7 shrink-0 cursor-grab touch-none items-center justify-center outline-none active:cursor-grabbing"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onKeyDown={onKey}
        tabIndex={0}
        role="button"
        aria-label="Resize panel"
      >
        <span className="h-[5px] w-9 rounded-full bg-faint/45 group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-brand" />
      </div>
      <div ref={scroller} className="no-scrollbar flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]">
        {children}
      </div>
    </section>
  );
}
