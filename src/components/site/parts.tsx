"use client";
// Website building blocks in the K-connect glass style: frosted panels over a deep, glowing backdrop.
import Image from "next/image";
import Link from "next/link";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { IconArrowRight } from "../icons.tsx";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-6xl px-4 ${className}`}>{children}</div>;
}

export function Section({ id, children, className = "" }: { id?: string; children: ReactNode; tone?: "bg" | "surface"; className?: string }) {
  return (
    <section id={id} className={`relative scroll-mt-24 py-16 sm:py-24 ${className}`}>
      <Container>{children}</Container>
    </section>
  );
}

export function SectionHead({ title, sub, center = true }: { title: string; sub?: string; center?: boolean }) {
  return (
    <div className={`mb-10 max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <h2 className="text-4xl font-medium tracking-tight text-balance sm:text-5xl">{title}</h2>
      {sub && <p className="mt-4 text-lg text-pretty text-muted">{sub}</p>}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="glass inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold tracking-wide uppercase">{children}</span>;
}

export function ButtonLink({ href, children, variant = "primary", download }: { href: string; children: ReactNode; variant?: "primary" | "secondary"; download?: boolean }) {
  const cls = `inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition hover:-translate-y-0.5 active:scale-[0.98] ${
    variant === "primary" ? "bg-brand text-brand-ink shadow-glass hover:brightness-110" : "glass text-text hover:bg-card-hover"
  }`;
  if (download || href.endsWith(".pdf") || href.endsWith(".zip"))
    return (
      <a href={href} download className={cls}>
        {children}
      </a>
    );
  return (
    <Link href={href} className={cls}>
      {children}
      {variant === "primary" && <IconArrowRight size={18} />}
    </Link>
  );
}

/** A glass card that leans towards the pointer, with a soft moving highlight (3D feel; still for reduced motion). */
export function TiltCard({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const el = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const n = el.current;
    if (!n || e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = n.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    n.style.transform = `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateZ(0)`;
    n.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(1)}%`);
    n.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(1)}%`);
  };
  const leave = () => {
    if (el.current) el.current.style.transform = "";
  };
  return (
    <div
      ref={el}
      onPointerMove={move}
      onPointerLeave={leave}
      className={`glass group relative overflow-hidden rounded-[26px] transition-transform duration-200 ease-out will-change-transform ${className}`}
      style={style}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: "radial-gradient(420px circle at var(--gx, 50%) var(--gy, 0%), rgb(255 255 255 / 0.10), transparent 60%)" }}
        aria-hidden
      />
      <div className="relative h-full w-full">{children}</div>
    </div>
  );
}

/** A phone-shaped frame around an app screenshot (390 × 844 logical pixels). */
export function PhoneShot({ src, alt, priority, className = "", style }: { src: string; alt: string; priority?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <div
      className={`relative w-full max-w-[300px] rounded-[2.6rem] border border-white/15 bg-[#05080d] p-2.5 shadow-[0_40px_80px_-24px_rgb(0_0_0/0.8)] ${className}`}
      style={style}
    >
      <Image src={src} alt={alt} width={390} height={844} unoptimized priority={priority} className="h-auto w-full rounded-[2.1rem] bg-surface-2" />
    </div>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="glass mx-auto max-w-3xl divide-y divide-line rounded-[26px]">
      {items.map((it) => (
        <details key={it.q} className="group px-5 py-1 sm:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-base font-semibold [&::-webkit-details-marker]:hidden">
            {it.q}
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-card text-muted transition-transform group-open:rotate-45" aria-hidden>
              +
            </span>
          </summary>
          <p className="pb-5 text-pretty text-muted">{it.a}</p>
        </details>
      ))}
    </div>
  );
}

/** A small icon tile used in feature lists. */
export function IconTile({ children, tone = "brand" }: { children: ReactNode; tone?: "brand" | "live" | "demo" | "plan" }) {
  const cls = {
    brand: "bg-brand-soft text-brand",
    live: "bg-live-soft text-live",
    demo: "bg-demo-soft text-demo",
    plan: "bg-plan/12 text-plan",
  }[tone];
  return <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${cls}`}>{children}</span>;
}

/** The website's backdrop: deep colour with slow glows and the real route network, fixed behind everything. */
export function Backdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute -top-40 -left-32 h-[520px] w-[520px] rounded-full bg-brand opacity-[0.16] blur-[120px]" />
      <div className="absolute top-1/3 -right-40 h-[560px] w-[560px] rounded-full bg-live opacity-[0.10] blur-[130px]" />
      <div className="absolute -bottom-48 left-1/4 h-[480px] w-[480px] rounded-full bg-plan opacity-[0.08] blur-[130px]" />
      <div
        className="absolute inset-0 bg-no-repeat opacity-[0.07] [background-position:center_30%] [background-size:1400px]"
        style={{ backgroundImage: "url(/site/network.svg)" }}
      />
    </div>
  );
}

/** The top of a page: Kigali's hills in 3D behind the content, fading into the page. */
export function PhotoHero({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`relative -mt-[76px] overflow-hidden pt-[76px] ${className}`}>
      <div className="absolute inset-0" aria-hidden>
        <Image src="/site/hero-3d.webp" alt="" fill priority unoptimized className="ken-burns object-cover object-center" />
        <div className="absolute inset-0" style={{ background: "color-mix(in srgb, var(--bg) 62%, transparent)" }} />
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, transparent 0%, transparent 55%, var(--bg) 100%)" }} />
      </div>
      <div className="relative">{children}</div>
    </section>
  );
}
