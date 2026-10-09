"use client";
// Website building blocks: plain surfaces, clear type, and colour only where it means something.
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { IconChevron } from "../icons.tsx";

export function Container({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-6xl px-4 sm:px-6 ${className}`}>{children}</div>;
}

export function Section({ id, children, className = "" }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={`relative scroll-mt-20 py-14 sm:py-20 ${className}`}>
      <Container>{children}</Container>
    </section>
  );
}

export function SectionHead({ title, sub, center = false }: { title: string; sub?: string; center?: boolean }) {
  return (
    <div className={`mb-8 max-w-2xl sm:mb-10 ${center ? "mx-auto text-center" : ""}`}>
      <h2 className="title-1 text-balance">{title}</h2>
      {sub && <p className="mt-3 text-lg leading-relaxed text-pretty text-muted">{sub}</p>}
    </div>
  );
}

/** A short line above a page title, in the brand colour. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return <p className="headline flex items-center gap-2 text-brand">{children}</p>;
}

export function ButtonLink({ href, children, variant = "primary", download }: { href: string; children: ReactNode; variant?: "primary" | "secondary" | "link"; download?: boolean }) {
  const cls =
    variant === "primary"
      ? "press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-brand px-5 text-[15px] font-semibold text-brand-ink hover:brightness-110"
      : variant === "secondary"
        ? "press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-brand-soft px-5 text-[15px] font-semibold text-brand hover:bg-brand/15"
        : "inline-flex h-11 items-center gap-0.5 text-[15px] font-semibold text-brand hover:underline underline-offset-4";
  if (download || href.endsWith(".pdf") || href.endsWith(".zip"))
    return (
      <a href={href} download className={cls}>
        {children}
      </a>
    );
  return (
    <Link href={href} className={cls}>
      {children}
      {variant === "link" && <IconChevron size={16} />}
    </Link>
  );
}

/** A plain content card. */
export function Tile({ children, className = "", style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`panel relative overflow-hidden rounded-[20px] ${className}`} style={style}>
      {children}
    </div>
  );
}

/** A phone-shaped frame around an app screenshot (390 × 844 logical pixels). */
export function PhoneShot({ src, alt, priority, className = "", style }: { src: string; alt: string; priority?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <div className={`relative w-full max-w-[300px] rounded-[2.6rem] bg-[#1c1c1e] p-[9px] shadow-[0_30px_60px_-30px_rgb(0_0_0/0.45)] ring-1 ring-black/10 ${className}`} style={style}>
      <Image src={src} alt={alt} width={390} height={844} unoptimized priority={priority} className="h-auto w-full rounded-[2.05rem] bg-surface-2" />
    </div>
  );
}

export function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <div className="panel mx-auto max-w-3xl divide-y divide-line rounded-[20px]">
      {items.map((it) => (
        <details key={it.q} className="group px-5 sm:px-6">
          <summary className="headline flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left [&::-webkit-details-marker]:hidden">
            {it.q}
            <IconChevron size={18} className="shrink-0 text-faint transition-transform duration-200 group-open:rotate-90" />
          </summary>
          <p className="pb-5 leading-relaxed text-pretty text-muted">{it.a}</p>
        </details>
      ))}
    </div>
  );
}

/** An icon in a feature list: just the symbol, in colour. */
export function IconTile({ children, tone = "brand" }: { children: ReactNode; tone?: "brand" | "live" | "demo" | "plan" }) {
  const cls = { brand: "text-brand", live: "text-live", demo: "text-demo", plan: "text-plan" }[tone];
  return <span className={`flex h-7 shrink-0 items-center ${cls}`}>{children}</span>;
}

/** The top of a page: room to breathe, nothing behind the words. */
export function PageHero({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`relative ${className}`}>{children}</section>;
}
