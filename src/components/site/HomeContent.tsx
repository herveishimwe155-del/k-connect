"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, type ReactNode } from "react";
import { haversine } from "@/core/geo.ts";
import { useFleet } from "@/lib/fleet.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { useApp, useT } from "@/lib/store.ts";
import { useSiteT } from "@/site/i18n/index.ts";
import ForecastStrip from "../charts/ForecastStrip.tsx";
import { IconBell, IconBus, IconClock, IconDownload, IconLayers, IconPark, IconPhone, IconPlace, IconRoute, IconSignal, IconTicket, IconUsers } from "../icons.tsx";
import { useServiceForecast } from "../shell/Chrome.tsx";
import ContactForm from "./ContactForm.tsx";
import { ButtonLink, Container, Eyebrow, Faq, IconTile, PhoneShot, Section, SectionHead, TiltCard } from "./parts.tsx";

export interface NetworkStats {
  routes: number;
  stops: number;
  parks: number;
}

/** People who installed K-connect on their home screen go straight to the map. */
function OpenInstalledAppOnMap() {
  const router = useRouter();
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone;
    if (standalone) router.replace("/map");
  }, [router]);
  return null;
}

function LiveNow() {
  const { t } = useSiteT();
  const { fleet } = useFleet(5000);
  if (!fleet.live.length) return null;
  return (
    <span className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-bold text-live">
      <span className="live-dot" />
      {t("hero.liveNow", { n: fleet.live.length })}
    </span>
  );
}

/** Right side of the hero: what is happening on the network right now (like the weather cards of a forecast app). */
function LiveCards() {
  const t = useT();
  const ix = useApp((s) => s.net);
  const { fleet } = useFleet(3000);
  const f = useServiceForecast();
  const hydrated = useHydrated();
  const parks = useMemo(() => {
    if (!ix) return [];
    return ix.net.parks
      .map((p) => ({ p, routes: ix.patternList.filter((g) => p.stops.includes(g.pattern.stops[0])).length }))
      .sort((a, b) => b.routes - a.routes)
      .slice(0, 3);
  }, [ix]);
  if (!hydrated || !ix) return <div className="hidden min-h-[420px] lg:block" />;
  const total = f.live + f.demo;
  return (
    <div className="flex flex-col gap-3">
      <TiltCard className="rise p-6">
        <div className="pointer-events-none absolute -top-16 -right-14 h-48 w-48 rounded-full bg-brand opacity-25 blur-3xl" aria-hidden />
        <div className="flex items-center gap-2 text-sm font-semibold">
          <IconPlace size={18} className="text-brand" />
          {t("now.title")}
        </div>
        <div className="mt-2 flex items-end gap-3">
          <span className="text-[84px] leading-none font-light tracking-tighter">{total}</span>
          <span className="mb-3 text-sm text-muted">{t("now.buses")}</span>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-line pt-4 text-sm">
          <div>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <span className="live-dot" /> {t("now.live")}
            </div>
            <div className="mt-0.5 text-lg font-semibold tabular">{f.live}</div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <IconRoute size={14} /> {t("now.routes")}
            </div>
            <div className="mt-0.5 text-lg font-semibold tabular">{ix.net.routes.length}</div>
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <IconClock size={14} /> {t("now.wait")}
            </div>
            <div className="mt-0.5 text-lg font-semibold tabular">{f.wait ? `~${f.wait} min` : "—"}</div>
          </div>
        </div>
      </TiltCard>
      {parks.map(({ p, routes }, i) => (
        <Link key={p.id} href={`/park/${p.id}`} className="block">
          <TiltCard className="rise flex items-center gap-3 px-5 py-4" style={{ animationDelay: `${100 + i * 80}ms` }}>
            <div className="flex w-full items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-muted">{t("park.title")}</div>
                <div className="truncate text-lg font-semibold">{p.name}</div>
                <div className="text-xs text-muted">
                  {routes} {t("now.routes")} · {t("park.onMap")}
                </div>
              </div>
              <span className="text-[42px] leading-none font-light tracking-tight tabular">
                {fleet.all.filter((v) => haversine(v.pos, [p.lon, p.lat]) <= p.radius).length}
              </span>
              <IconPark size={20} className="text-brand" />
            </div>
          </TiltCard>
        </Link>
      ))}
    </div>
  );
}

function Forecast() {
  const t = useT();
  const f = useServiceForecast();
  if (!useHydrated() || !f.points.length) return null;
  return (
    <div className="glass rise rounded-[26px] px-3 pt-3 pb-1" style={{ animationDelay: "200ms" }}>
      <div className="flex items-baseline justify-between px-2">
        <span className="text-sm font-bold">{t("forecast.title")}</span>
        <span className="text-xs text-faint">{t("forecast.note")}</span>
      </div>
      <ForecastStrip points={f.points} nowHour={f.nowHour} className="mt-1" />
    </div>
  );
}

function Feature({ icon, title, body, delay }: { icon: ReactNode; title: string; body: string; delay: number }) {
  return (
    <TiltCard className="rise p-6" style={{ animationDelay: `${delay}ms` }}>
      <IconTile>{icon}</IconTile>
      <h3 className="mt-4 text-lg font-semibold">{title}</h3>
      <p className="mt-1.5 text-pretty text-muted">{body}</p>
    </TiltCard>
  );
}

/** The bus pills exactly as they look on the map: solid for LIVE, dashed for DEMO. */
function BusPill({ kind }: { kind: "live" | "estimated" | "demo" }) {
  if (kind === "estimated")
    return (
      <span className="inline-flex h-8 min-w-14 items-center justify-center rounded-full border-2 border-dashed border-white/80 bg-[#12823b]/75 px-3 text-sm font-extrabold text-white">
        302
      </span>
    );
  return kind === "live" ? (
    <span className="inline-flex h-8 min-w-14 items-center justify-center rounded-full border-2 border-white bg-[#12823b] px-3 text-sm font-extrabold text-white shadow">
      302
    </span>
  ) : (
    <span className="inline-flex h-8 min-w-14 items-center justify-center rounded-full border-2 border-dashed border-[#3ddc77] bg-card px-3 text-sm font-extrabold text-[#3ddc77]">
      302
    </span>
  );
}

export default function HomeContent({ stats }: { stats: NetworkStats }) {
  const { t } = useSiteT();

  return (
    <>
      <OpenInstalledAppOnMap />

      {/* hero: Kigali's hills in 3D, the headline on the left, the network right now on the right */}
      <section className="relative -mt-[76px] flex min-h-[100svh] flex-col overflow-hidden pt-[76px]">
        <div className="absolute inset-0" aria-hidden>
          <Image src="/site/hero-3d.webp" alt="" fill priority unoptimized className="ken-burns object-cover object-center" />
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 72%, transparent) 38%, color-mix(in srgb, var(--bg) 10%, transparent) 75%)" }}
          />
          <div
            className="absolute inset-0"
            style={{ background: "linear-gradient(180deg, color-mix(in srgb, var(--bg) 55%, transparent) 0%, transparent 28%, transparent 62%, var(--bg) 100%)" }}
          />
        </div>
        <Container className="relative grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rise">
            <Eyebrow>
              <span className="h-2 w-2 rounded-full bg-sun" />
              {t("hero.eyebrow")}
            </Eyebrow>
            <h1 className="mt-6 text-6xl leading-[0.98] font-medium tracking-tight text-balance sm:text-7xl lg:text-[88px]">{t("hero.title")}</h1>
            <p className="mt-6 max-w-xl text-lg text-pretty text-muted sm:text-xl">{t("hero.body")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/map">{t("hero.cta")}</ButtonLink>
              <ButtonLink href="/plan" variant="secondary">
                {t("hero.plan")}
              </ButtonLink>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <LiveNow />
              <span className="text-sm text-muted">{t("hero.langs")}</span>
            </div>
          </div>
          <LiveCards />
        </Container>
        <Container className="relative w-full pb-8">
          <Forecast />
        </Container>
      </section>

      <Section className="pt-6 sm:pt-10">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            [stats.routes, t("stats.routes")],
            [stats.stops, t("stats.stops")],
            [stats.parks, t("stats.parks")],
            [4, t("stats.langs")],
          ].map(([n, label]) => (
            <TiltCard key={String(label)} className="px-5 py-6 text-center">
              <dt className="sr-only">{label}</dt>
              <dd className="text-5xl font-light tracking-tight tabular">{n}</dd>
              <dd className="mt-1 text-sm font-semibold text-muted">{label}</dd>
            </TiltCard>
          ))}
        </dl>
      </Section>

      <Section>
        <SectionHead title={t("feat.title")} sub={t("feat.sub")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Feature delay={0} icon={<IconBus size={22} />} title={t("feat.live.t")} body={t("feat.live.b")} />
          <Feature delay={50} icon={<IconClock size={22} />} title={t("feat.minutes.t")} body={t("feat.minutes.b")} />
          <Feature delay={100} icon={<IconPark size={22} />} title={t("feat.parks.t")} body={t("feat.parks.b")} />
          <Feature delay={150} icon={<IconRoute size={22} />} title={t("feat.plan.t")} body={t("feat.plan.b")} />
          <Feature delay={200} icon={<IconBell size={22} />} title={t("feat.alerts.t")} body={t("feat.alerts.b")} />
          <Feature delay={250} icon={<IconTicket size={22} />} title={t("feat.fares.t")} body={t("feat.fares.b")} />
          <Feature delay={300} icon={<IconLayers size={22} />} title={t("feat.views.t")} body={t("feat.views.b")} />
          <Feature delay={350} icon={<IconSignal size={22} />} title={t("feat.light.t")} body={t("feat.light.b")} />
        </div>
      </Section>

      <Section id="how">
        <SectionHead title={t("how.title")} sub={t("how.sub")} />
        <ol className="grid gap-4 md:grid-cols-3">
          {(
            [
              [<IconPhone key="i" size={22} />, t("how.1.t"), t("how.1.b")],
              [<IconUsers key="i" size={22} />, t("how.2.t"), t("how.2.b")],
              [<IconBus key="i" size={22} />, t("how.3.t"), t("how.3.b")],
            ] as const
          ).map(([icon, title, body], i) => (
            <li key={title}>
              <TiltCard className="h-full p-6">
                <span className="absolute top-3 right-5 text-7xl font-light text-line tabular" aria-hidden>
                  {i + 1}
                </span>
                <IconTile>{icon}</IconTile>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-1.5 text-pretty text-muted">{body}</p>
              </TiltCard>
            </li>
          ))}
        </ol>

        <div className="glass mt-12 rounded-[26px] p-6 sm:p-8">
          <h3 className="text-2xl font-medium tracking-tight">{t("honest.title")}</h3>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <div className="flex gap-4">
              <BusPill kind="live" />
              <p className="text-pretty">
                <span className="mr-2 inline-flex items-center gap-1.5 rounded-full bg-live-soft px-2 py-0.5 text-xs font-bold text-live">
                  <span className="live-dot" />
                  LIVE
                </span>
                {t("honest.live")}
              </p>
            </div>
            <div className="flex gap-4">
              <BusPill kind="estimated" />
              <p className="text-pretty">
                <span className="mr-2 inline-flex rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">≈ {t("honest.estTag")}</span>
                {t("honest.est")}
              </p>
            </div>
            <div className="flex gap-4">
              <BusPill kind="demo" />
              <p className="text-pretty">
                <span className="mr-2 inline-flex rounded-full border border-dashed border-demo/60 bg-demo-soft px-2 py-0.5 text-xs font-bold text-demo">DEMO</span>
                {t("honest.demo")}
              </p>
            </div>
          </div>
          <p className="mt-6 border-t border-line pt-5 text-sm text-pretty text-muted">{t("honest.note")}</p>
        </div>
      </Section>

      <Section>
        <SectionHead title={t("shots.title")} />
        <figure className="[perspective:1800px]">
          <div className="glass overflow-hidden rounded-[28px] p-2 transition-transform duration-700 [transform:rotateX(9deg)] hover:[transform:rotateX(0deg)]">
            <Image src="/site/desktop-3d.webp" alt={t("shots.3d")} width={1440} height={900} unoptimized className="h-auto w-full rounded-[22px]" />
          </div>
          <figcaption className="mt-4 text-center text-sm font-semibold text-muted">{t("shots.3d")}</figcaption>
        </figure>
        <div className="mt-16 grid justify-items-center gap-12 [perspective:1400px] sm:grid-cols-3">
          {(
            [
              ["/site/phone-stop.webp", t("shots.stop"), "rotateY(14deg)"],
              ["/site/phone-park.webp", t("shots.park"), "translateY(-18px)"],
              ["/site/phone-plan.webp", t("shots.plan"), "rotateY(-14deg)"],
            ] as const
          ).map(([src, caption, tf]) => (
            <figure key={src} className="flex max-w-[300px] flex-col items-center">
              <PhoneShot src={src} alt={caption} className="transition-transform duration-500 hover:[transform:none]" style={{ transform: tf }} />
              <figcaption className="mt-5 text-center text-sm font-semibold text-pretty text-muted">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section>
        <SectionHead title={t("install.title")} sub={t("install.sub")} />
        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
          {(
            [
              [t("install.android.t"), t("install.android.b")],
              [t("install.iphone.t"), t("install.iphone.b")],
            ] as const
          ).map(([title, body]) => (
            <TiltCard key={title} className="p-6">
              <div className="flex gap-4">
                <IconTile>
                  <IconDownload size={22} />
                </IconTile>
                <div>
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-pretty text-muted">{body}</p>
                </div>
              </div>
            </TiltCard>
          ))}
        </div>
      </Section>

      <Section>
        <div className="grid gap-4 md:grid-cols-2">
          <Link href="/drivers" className="group relative overflow-hidden rounded-[26px] bg-brand p-8 text-brand-ink shadow-glass transition hover:-translate-y-1">
            <div className="pointer-events-none absolute -right-16 -bottom-20 h-64 w-64 rounded-full bg-white opacity-20 blur-3xl" aria-hidden />
            <IconBus size={32} />
            <h3 className="mt-6 text-3xl font-medium tracking-tight">{t("aud.cond.t")}</h3>
            <p className="mt-2 max-w-md text-pretty opacity-90">{t("aud.cond.b")}</p>
            <span className="mt-6 inline-flex items-center gap-2 font-bold underline-offset-4 group-hover:underline">{t("aud.cond.cta")} →</span>
          </Link>
          <Link href="/partners" className="block">
            <TiltCard className="h-full p-8">
              <span className="text-brand">
                <IconRoute size={32} />
              </span>
              <h3 className="mt-6 text-3xl font-medium tracking-tight">{t("aud.part.t")}</h3>
              <p className="mt-2 max-w-md text-pretty text-muted">{t("aud.part.b")}</p>
              <span className="mt-6 inline-flex items-center gap-2 font-bold text-brand">{t("aud.part.cta")} →</span>
            </TiltCard>
          </Link>
        </div>
      </Section>

      <Section>
        <SectionHead title={t("faq.title")} />
        <Faq
          items={[
            { q: t("faq.free.q"), a: t("faq.free.a") },
            { q: t("faq.official.q"), a: t("faq.official.a") },
            { q: t("faq.demo.q"), a: t("faq.demo.a") },
            { q: t("faq.privacy.q"), a: t("faq.privacy.a") },
            { q: t("faq.data.q"), a: t("faq.data.a") },
            { q: t("faq.wrong.q"), a: t("faq.wrong.a") },
          ]}
        />
      </Section>

      <Section id="contact">
        <div className="mx-auto max-w-3xl">
          <SectionHead title={t("contact.title")} sub={t("contact.sub")} />
          <ContactForm />
        </div>
      </Section>

      <Section className="pb-24">
        <div className="relative overflow-hidden rounded-[32px] p-10 sm:p-14">
          <Image src="/site/hero-3d.webp" alt="" fill unoptimized className="object-cover" aria-hidden />
          <div className="absolute inset-0 bg-gradient-to-r from-[#03121d]/90 via-[#03121d]/60 to-[#0072bb]/40" aria-hidden />
          <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <h2 className="max-w-xl text-4xl font-medium tracking-tight text-balance text-white sm:text-5xl">{t("final.title")}</h2>
            <Link
              href="/map"
              className="inline-flex h-14 shrink-0 items-center gap-2 rounded-full bg-white px-8 text-lg font-bold text-[#0072bb] shadow-lg transition hover:-translate-y-0.5"
            >
              <span className="live-dot" />
              {t("final.cta")}
            </Link>
          </div>
        </div>
      </Section>
    </>
  );
}
