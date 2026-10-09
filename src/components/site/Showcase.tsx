"use client";
// The website's 3D pieces: a stack of phones that follows the mouse and the scroll, a ring of app
// screens to drag and spin, a ribbon of real Kigali routes, and a screenshot that straightens as it
// scrolls into view. All of them sit still when the phone asks for less motion.
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { reducedMotion } from "@/lib/spring.ts";
import { useApp } from "@/lib/store.ts";
import { useSiteT } from "@/site/i18n/index.ts";
import { IconBack, IconChevron } from "../icons.tsx";
import { useScrollProgress } from "./motion.tsx";

/** Three phones in 3D: the middle one in front, the others turned away behind it. */
export function PhoneStack({ shots }: { shots: [{ src: string; alt: string }, { src: string; alt: string }, { src: string; alt: string }] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;
    const tick = () => {
      raf = 0;
      // ease towards the pointer, so the phones drift rather than jump
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      el.style.setProperty("--mx", cx.toFixed(4));
      el.style.setProperty("--my", cy.toFixed(4));
      el.style.setProperty("--s", Math.min(1, window.scrollY / 700).toFixed(3));
      if (Math.abs(tx - cx) > 0.0005 || Math.abs(ty - cy) > 0.0005) raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!raf && !reducedMotion()) raf = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
      kick();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("scroll", kick, { passive: true });
    kick();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", kick);
    };
  }, []);
  const [left, center, right] = shots;
  return (
    <div ref={ref} className="stack" aria-label={center.alt} role="img">
      {(
        [
          [left, "stack-l", 160],
          [right, "stack-r", 280],
          [center, "stack-c", 0],
        ] as const
      ).map(([s, cls, delay]) => (
        <div key={cls} className={`stack-phone ${cls}`} style={{ animationDelay: `${delay}ms` }}>
          <Image
            src={s.src}
            alt=""
            width={390}
            height={844}
            unoptimized
            priority={cls === "stack-c"}
            className="h-auto w-full rounded-[2.05rem] bg-surface-2"
          />
        </div>
      ))}
      <div className="stack-floor" aria-hidden />
    </div>
  );
}

const shortest = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;

/** App screens on a 3D ring: drag to spin, arrows or keys to step, it turns by itself when left alone. */
export function ScreenRing({ items: screens }: { items: { src: string; caption: string }[] }) {
  // a ring needs enough cards to look round: show the screens twice when there are few
  const items = screens.length < 8 ? [...screens, ...screens] : screens;
  const { t } = useSiteT();
  const N = items.length;
  const STEP = 360 / N;
  const stage = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const rot = useRef(0);
  const target = useRef(0);
  const drag = useRef<{ x: number; start: number; moved: boolean; id: number } | null>(null);
  const justDragged = useRef(false);
  const paused = useRef(false);
  const [active, setActive] = useState(0);

  const step = (dir: number) => {
    target.current = Math.round(target.current / STEP) * STEP - dir * STEP;
  };

  useEffect(() => {
    const reduce = reducedMotion();
    let raf = 0;
    let last = performance.now();
    let idle = 0;
    let visible = false;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    if (stage.current) io.observe(stage.current);
    const radius = () => {
      const w = cards.current[0]?.offsetWidth || 200;
      return Math.round(w / 2 / Math.tan(Math.PI / N) + w * 0.35);
    };
    let R = radius();
    const onResize = () => (R = radius());
    window.addEventListener("resize", onResize);
    const tick = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (visible && ring.current) {
        if (!drag.current && !paused.current && !reduce) {
          idle += dt;
          if (idle > 3200) {
            idle = 0;
            step(1);
          }
        } else idle = 0;
        rot.current += (target.current - rot.current) * (reduce ? 1 : Math.min(1, dt * 0.006));
        ring.current.style.transform = `translateZ(${-R}px) rotateX(-6deg) rotateY(${rot.current}deg)`;
        cards.current.forEach((card, i) => {
          if (!card) return;
          const facing = (Math.cos(((i * STEP + rot.current) * Math.PI) / 180) + 1) / 2; // 1 front, 0 back
          card.style.transform = `rotateY(${i * STEP}deg) translateZ(${R}px)`;
          card.style.opacity = (0.25 + 0.75 * facing).toFixed(3);
          card.style.filter = `brightness(${(0.5 + 0.5 * facing).toFixed(3)})`;
        });
        const idx = ((Math.round(-target.current / STEP) % N) + N) % N;
        setActive((p) => (p === idx ? p : idx));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      window.removeEventListener("resize", onResize);
    };
    // the ring is set up once; N never changes for a mounted ring
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, start: target.current, moved: false, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) {
      d.moved = true;
      stage.current?.setPointerCapture(d.id);
    }
    if (d.moved) target.current = d.start + dx * 0.35;
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      target.current = Math.round(target.current / STEP) * STEP;
      justDragged.current = true;
      setTimeout(() => (justDragged.current = false), 0);
    }
  };

  return (
    <div>
      <div
        ref={stage}
        className="ring-stage"
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label={t("shots.drag")}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerEnter={() => (paused.current = true)}
        onPointerLeave={() => {
          paused.current = false;
          onUp();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") step(1);
          else if (e.key === "ArrowLeft") step(-1);
          else return;
          e.preventDefault();
        }}
      >
        <div ref={ring} className="ring">
          {items.map((it, i) => (
            <button
              key={`${it.src}-${i}`}
              ref={(el) => {
                cards.current[i] = el;
              }}
              type="button"
              tabIndex={-1}
              aria-label={it.caption}
              className={`ring-card active:scale-100 ${i === active ? "is-active" : ""}`}
              onClick={() => {
                if (!justDragged.current) target.current += shortest(target.current, -i * STEP);
              }}
            >
              <Image src={it.src} alt="" width={390} height={844} unoptimized draggable={false} className="h-full w-full rounded-[1.6rem] object-cover" />
            </button>
          ))}
        </div>
        <div className="ring-floor" aria-hidden />
      </div>
      <div className="mt-2 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label={t("shots.prev")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card hover:bg-card-hover"
        >
          <IconBack size={20} />
        </button>
        <p key={active} className="ring-caption headline min-h-12 max-w-xs text-center text-pretty" aria-live="polite">
          {items[active].caption}
        </p>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label={t("shots.next")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-card hover:bg-card-hover"
        >
          <IconChevron size={20} />
        </button>
      </div>
      <p className="footnote mt-1 text-center text-muted">{t("shots.drag")}</p>
    </div>
  );
}

/** Real routes gliding past, each in its own colour (pauses under the mouse). */
export function RouteRibbon() {
  const { t } = useSiteT();
  const ix = useApp((s) => s.net);
  const routes = useMemo(() => (ix ? [...ix.net.routes].sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true })) : []), [ix]);
  if (!routes.length) return <div className="h-14" />;
  const row = routes.map((r) => (
    <span
      key={r.ref}
      className="mr-3 inline-flex shrink-0 items-center gap-2 rounded-full bg-surface py-1.5 pr-4 pl-1.5 text-sm font-medium shadow-[0_0_0_1px_var(--card-border)]"
    >
      <span
        className="inline-flex h-7 min-w-10 items-center justify-center rounded-full px-2 text-sm font-extrabold text-white tabular"
        style={{ background: r.color }}
      >
        {r.ref}
      </span>
      <span className="whitespace-nowrap">{r.name}</span>
    </span>
  ));
  return (
    <div className="ribbon relative overflow-hidden py-2" aria-label={t("ribbon.label")} role="marquee">
      <div className="ribbon-track flex w-max">
        {row}
        <span aria-hidden className="flex">
          {row}
        </span>
      </div>
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-bg to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-bg to-transparent" />
    </div>
  );
}

/** A big screenshot that lies back in 3D and straightens up as it scrolls into view. */
export function ScrollTiltShot({ src, alt, width, height }: { src: string; alt: string; width: number; height: number }) {
  const ref = useScrollProgress<HTMLDivElement>();
  return (
    <div ref={ref} className="scroll-tilt" style={{ "--p": 0 } as CSSProperties}>
      <Image src={src} alt={alt} width={width} height={height} unoptimized className="scroll-tilt-img h-auto w-full rounded-[18px] ring-1 ring-black/10" />
    </div>
  );
}
