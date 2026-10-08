"use client";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { IconArrowRight } from "../icons.tsx";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-6xl px-4 ${className}`}>{children}</div>;
}

export function Section({ id, children, tone = "bg", className = "" }: { id?: string; children: ReactNode; tone?: "bg" | "surface"; className?: string }) {
  return (
    <section id={id} className={`scroll-mt-20 py-16 sm:py-24 ${tone === "surface" ? "border-y border-line bg-surface" : ""} ${className}`}>
      <Container>{children}</Container>
    </section>
  );
}

export function SectionHead({ title, sub, center = true }: { title: string; sub?: string; center?: boolean }) {
  return (
    <div className={`mb-10 max-w-2xl ${center ? "mx-auto text-center" : ""}`}>
      <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {sub && <p className="mt-3 text-lg text-pretty text-muted">{sub}</p>}
    </div>
  );
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold tracking-wide text-muted uppercase">
      {children}
    </span>
  );
}

export function ButtonLink({ href, children, variant = "primary", download }: { href: string; children: ReactNode; variant?: "primary" | "secondary"; download?: boolean }) {
  const cls = `inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition active:scale-[0.98] ${
    variant === "primary" ? "bg-brand text-brand-ink shadow-sheet hover:brightness-110" : "border border-line bg-surface text-text hover:bg-surface-2"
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

/** A phone-shaped frame around an app screenshot (390 × 844 logical pixels). */
export function PhoneShot({ src, alt, priority, className = "" }: { src: string; alt: string; priority?: boolean; className?: string }) {
  return (
    <div className={`relative w-full max-w-[300px] rounded-[2.6rem] border border-line bg-[#0d1726] p-2.5 shadow-[0_30px_60px_-20px_rgb(13_23_38/0.45)] ${className}`}>
      <Image src={src} alt={alt} width={390} height={844} unoptimized priority={priority} className="h-auto w-full rounded-[2.1rem] bg-surface-2" />
    </div>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="mx-auto max-w-3xl divide-y divide-line rounded-3xl border border-line bg-surface">
      {items.map((it) => (
        <details key={it.q} className="group px-5 py-1 sm:px-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-base font-bold [&::-webkit-details-marker]:hidden">
            {it.q}
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted transition-transform group-open:rotate-45" aria-hidden>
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
