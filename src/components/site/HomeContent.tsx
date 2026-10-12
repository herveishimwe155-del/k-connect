"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, type ReactNode } from "react";
import { haversine } from "@/core/geo.ts";
import { useFleet } from "@/lib/fleet.ts";
import { useHydrated } from "@/lib/hydrated.ts";
import { useApp, useT } from "@/lib/store.ts";
import { useSiteT } from "@/site/i18n/index.ts";
import ForecastStrip from "../charts/ForecastStrip.tsx";
import { IconBell, IconBus, IconChevron, IconClock, IconDownload, IconLayers, IconPark, IconRoute, IconSignal, IconTicket } from "../icons.tsx";
import { useServiceForecast } from "../shell/Chrome.tsx";
import ContactForm from "./ContactForm.tsx";
import { CountUp, Reveal, SplitText, Tilt } from "./motion.tsx";
import { ButtonLink, Container, Eyebrow, Faq, IconTile, Section, SectionHead, Tile } from "./parts.tsx";
import { PhoneStack, RouteRibbon, ScreenRing, ScrollTiltShot } from "./Showcase.tsx";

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
    if (standalone) router.replace(useApp.getState().home === "simple" ? "/go" : "/map");
  }, [router]);
  return null;
}

function LiveNow() {
  const { t } = useSiteT();
  const { fleet } = useFleet(5000);
  if (!fleet.live.length) return null;
  return (
    <span className="footnote inline-flex items-center gap-2 font-semibold text-live">
      <span className="live-dot" />
      {t("hero.liveNow", { n: fleet.live.length })}
    </span>
  );
}

/** What is happening on the network right now: the numbers, the busiest bus parks, and today's service by the hour. */
function RightNow() {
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
  if (!hydrated || !ix) return <div className="panel min-h-[380px] rounded-[20px]" />;
  return (
    <div className="panel overflow-hidden rounded-[20px]">
      <div className="grid md:grid-cols-[0.9fr_1.1fr]">
        <div className="p-6 sm:p-8">
          <p className="footnote font-semibold text-muted">{t("now.title")}</p>
          <p className="mt-2 flex items-baseline gap-3">
            <span className="text-7xl font-semibold tracking-[-0.04em] tabular">{f.live + f.demo}</span>
            <span className="text-muted">{t("now.buses")}</span>
          </p>
          <dl className="mt-8 grid grid-cols-3 gap-4">
            <div>
              <dt className="footnote flex items-center gap-1.5 text-muted">
                <span className="live-dot" /> {t("now.live")}
              </dt>
              <dd className="title-2 mt-1 tabular">{f.live}</dd>
            </div>
            <div>
              <dt className="footnote text-muted">{t("now.routes")}</dt>
              <dd className="title-2 mt-1 tabular">{ix.net.routes.length}</dd>
            </div>
            <div>
              <dt className="footnote text-muted">{t("now.wait")}</dt>
              <dd className="title-2 mt-1 tabular">{f.wait ? `~${f.wait} min` : "—"}</dd>
            </div>
          </dl>
        </div>
        <ul className="divide-y divide-line border-t border-line md:border-t-0 md:border-l">
          {parks.map(({ p, routes }) => (
            <li key={p.id}>
              <Link href={`/park/${p.id}`} className="flex items-center gap-4 px-6 py-5 transition-colors hover:bg-card active:bg-card-hover sm:px-8">
                <div className="min-w-0 flex-1">
                  <p className="headline truncate">{p.name}</p>
                  <p className="footnote text-muted">
                    {t("park.title")} · {routes} {t("now.routes")}
                  </p>
                </div>
                <span className="text-right">
                  <span className="title-2 block tabular">{fleet.all.filter((v) => haversine(v.pos, [p.lon, p.lat]) <= p.radius).length}</span>
                  <span className="footnote text-muted">{t("park.onMap")}</span>
                </span>
                <IconChevron size={18} className="shrink-0 text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {f.points.length > 0 && (
        <div className="border-t border-line px-4 pt-4 pb-2 sm:px-6">
          <div className="flex items-baseline justify-between px-2">
            <span className="text-sm font-semibold">{t("forecast.title")}</span>
            <span className="text-xs text-faint">{t("forecast.note")}</span>
          </div>
          <ForecastStrip points={f.points} nowHour={f.nowHour} className="mt-1" />
        </div>
      )}
    </div>
  );
}

function Feature({ icon, title, body, delay }: { icon: ReactNode; title: string; body: string; delay: number }) {
  return (
    <Reveal delay={delay} className="h-full">
      <Tilt className="panel h-full rounded-[20px] p-6">
        <IconTile>{icon}</IconTile>
        <h3 className="headline mt-3">{title}</h3>
        <p className="mt-1 leading-relaxed text-pretty text-muted">{body}</p>
      </Tilt>
    </Reveal>
  );
}

/** The bus pills exactly as they look on the map: solid for LIVE, faded and dashed for ESTIMATED, outlined for DEMO. */
function BusPill({ kind }: { kind: "live" | "estimated" | "demo" }) {
  const base = "inline-flex h-8 min-w-14 shrink-0 items-center justify-center rounded-full border-2 px-3 text-sm font-extrabold";
  if (kind === "estimated") return <span className={`${base} border-dashed border-white/80 bg-[#12823b]/75 text-white`}>302</span>;
  if (kind === "live") return <span className={`${base} border-white bg-[#12823b] text-white shadow-sm`}>302</span>;
  return <span className={`${base} border-dashed border-[#12823b] bg-surface text-[#12823b] dark:border-[#3ddc77] dark:text-[#3ddc77]`}>302</span>;
}

export default function HomeContent({ stats }: { stats: NetworkStats }) {
  const { t } = useSiteT();

  return (
    <>
      <OpenInstalledAppOnMap />

      {/* the headline, and the app itself in 3D: three phones that follow the mouse and the scroll */}
      <section className="overflow-hidden pt-10 sm:pt-14">
        <Container className="grid items-center gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
          <div>
            <Reveal>
              <Eyebrow>
                <span className="h-2 w-2 rounded-full bg-sun" aria-hidden />
                {t("hero.eyebrow")}
              </Eyebrow>
            </Reveal>
            <h1 className="display mt-4 text-balance">
              <SplitText text={t("hero.title")} delay={120} stagger={90} />
            </h1>
            <Reveal delay={450}>
              <p className="mt-5 max-w-xl text-xl leading-relaxed text-pretty text-muted">{t("hero.body")}</p>
            </Reveal>
            <Reveal delay={600} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <ButtonLink href="/map">{t("hero.cta")}</ButtonLink>
              <ButtonLink href="/go" variant="link">
                {t("hero.plan")}
              </ButtonLink>
            </Reveal>
            <Reveal delay={750} className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
              <LiveNow />
              <span className="footnote text-muted">{t("hero.langs")}</span>
            </Reveal>
          </div>
          <PhoneStack
            shots={[
              { src: "/site/phone-park.webp", alt: t("shots.park") },
              { src: "/site/phone-stop.webp", alt: t("hero.shotAlt") },
              { src: "/site/phone-plan.webp", alt: t("shots.plan") },
            ]}
          />
        </Container>
      </section>

      <div className="mt-4">
        <RouteRibbon />
      </div>

      <Container>
        <dl className="mt-10 grid grid-cols-2 border-t border-line sm:grid-cols-4">
          {(
            [
              [stats.routes, t("stats.routes")],
              [stats.stops, t("stats.stops")],
              [stats.parks, t("stats.parks")],
              [4, t("stats.langs")],
            ] as const
          ).map(([n, label], i) => (
            <Reveal key={label} delay={i * 90} className="flex flex-col-reverse py-5 pr-4">
              <dt className="footnote text-muted">{label}</dt>
              <dd className="title-1">
                <CountUp value={n} />
              </dd>
            </Reveal>
          ))}
        </dl>
      </Container>

      <Section>
        <Reveal variant="scale">
          <Tilt max={3} glare={false} className="rounded-[20px]">
            <RightNow />
          </Tilt>
        </Reveal>
      </Section>

      <Section>
        <Reveal>
          <SectionHead title={t("feat.title")} sub={t("feat.sub")} />
        </Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Feature delay={0} icon={<IconBus size={24} />} title={t("feat.live.t")} body={t("feat.live.b")} />
          <Feature delay={70} icon={<IconClock size={24} />} title={t("feat.minutes.t")} body={t("feat.minutes.b")} />
          <Feature delay={140} icon={<IconPark size={24} />} title={t("feat.parks.t")} body={t("feat.parks.b")} />
          <Feature delay={210} icon={<IconRoute size={24} />} title={t("feat.plan.t")} body={t("feat.plan.b")} />
          <Feature delay={0} icon={<IconBell size={24} />} title={t("feat.alerts.t")} body={t("feat.alerts.b")} />
          <Feature delay={70} icon={<IconTicket size={24} />} title={t("feat.fares.t")} body={t("feat.fares.b")} />
          <Feature delay={140} icon={<IconLayers size={24} />} title={t("feat.views.t")} body={t("feat.views.b")} />
          <Feature delay={210} icon={<IconSignal size={24} />} title={t("feat.light.t")} body={t("feat.light.b")} />
        </div>
      </Section>

      <Section>
        <Reveal>
          <SectionHead title={t("shots.title")} center />
        </Reveal>
        <ScreenRing
          items={[
            { src: "/site/phone-map.webp", caption: t("shots.map") },
            { src: "/site/phone-stop.webp", caption: t("shots.stop") },
            { src: "/site/phone-park.webp", caption: t("shots.park") },
            { src: "/site/phone-plan.webp", caption: t("shots.plan") },
            { src: "/site/phone-route.webp", caption: t("shots.route") },
          ]}
        />
        <figure className="mt-16">
          <ScrollTiltShot src="/site/desktop-3d.webp" alt={t("shots.3d")} width={1440} height={900} />
          <figcaption className="footnote mt-4 text-center text-muted">{t("shots.3d")}</figcaption>
        </figure>
      </Section>

      <Section id="how">
        <Reveal>
          <SectionHead title={t("how.title")} sub={t("how.sub")} />
        </Reveal>
        <ol className="grid gap-8 md:grid-cols-3">
          {(
            [
              [t("how.1.t"), t("how.1.b")],
              [t("how.2.t"), t("how.2.b")],
              [t("how.3.t"), t("how.3.b")],
            ] as const
          ).map(([title, body], i) => (
            <Reveal as="li" key={title} delay={i * 120} className="border-t border-line pt-5">
              <span className="title-1 block text-brand tabular">{i + 1}</span>
              <h3 className="headline mt-2">{title}</h3>
              <p className="mt-1 leading-relaxed text-pretty text-muted">{body}</p>
            </Reveal>
          ))}
        </ol>

        <Reveal variant="scale">
          <Tile className="mt-14 p-6 sm:p-8">
            <h3 className="title-2">{t("honest.title")}</h3>
            <div className="mt-6 grid gap-6 lg:grid-cols-3">
              <div className="flex gap-4">
                <BusPill kind="live" />
                <p className="leading-relaxed text-pretty">
                  <span className="mr-2 inline-flex items-center gap-1.5 rounded-full bg-live-soft px-2 py-0.5 text-xs font-bold text-live">
                    <span className="live-dot" />
                    LIVE
                  </span>
                  {t("honest.live")}
                </p>
              </div>
              <div className="flex gap-4">
                <BusPill kind="estimated" />
                <p className="leading-relaxed text-pretty">
                  <span className="mr-2 inline-flex rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">≈ {t("honest.estTag")}</span>
                  {t("honest.est")}
                </p>
              </div>
              <div className="flex gap-4">
                <BusPill kind="demo" />
                <p className="leading-relaxed text-pretty">
                  <span className="mr-2 inline-flex rounded-full border border-dashed border-demo/60 bg-demo-soft px-2 py-0.5 text-xs font-bold text-demo">
                    DEMO
                  </span>
                  {t("honest.demo")}
                </p>
              </div>
            </div>
            <p className="footnote mt-6 border-t border-line pt-5 text-pretty text-muted">{t("honest.note")}</p>
          </Tile>
        </Reveal>
      </Section>

      <Section>
        <Reveal>
          <SectionHead title={t("install.title")} sub={t("install.sub")} />
        </Reveal>
        <div className="grid gap-4 md:grid-cols-2">
          {(
            [
              [t("install.android.t"), t("install.android.b")],
              [t("install.iphone.t"), t("install.iphone.b")],
            ] as const
          ).map(([title, body], i) => (
            <Reveal key={title} variant={i ? "right" : "left"}>
              <Tilt className="panel h-full rounded-[20px] p-6">
                <IconTile>
                  <IconDownload size={22} />
                </IconTile>
                <h3 className="headline mt-3">{title}</h3>
                <p className="mt-1 leading-relaxed text-pretty text-muted">{body}</p>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </Section>

      <Section>
        <div className="grid gap-4 md:grid-cols-2">
          {(
            [
              ["/drivers", <IconBus key="i" size={26} />, t("aud.cond.t"), t("aud.cond.b"), t("aud.cond.cta")],
              ["/partners", <IconRoute key="i" size={26} />, t("aud.part.t"), t("aud.part.b"), t("aud.part.cta")],
            ] as const
          ).map(([href, icon, title, body, cta], i) => (
            <Reveal key={href} delay={i * 120} className="h-full">
              <Link href={href} className="group block h-full">
                <Tilt className="panel h-full rounded-[20px] p-6 sm:p-8">
                  <IconTile>{icon}</IconTile>
                  <h3 className="title-2 mt-4">{title}</h3>
                  <p className="mt-2 max-w-md leading-relaxed text-pretty text-muted">{body}</p>
                  <span className="mt-5 inline-flex items-center gap-0.5 font-semibold text-brand underline-offset-4 group-hover:underline">
                    {cta}
                    <IconChevron size={16} />
                  </span>
                </Tilt>
              </Link>
            </Reveal>
          ))}
        </div>
      </Section>

      <Section>
        <Reveal>
          <SectionHead title={t("faq.title")} />
        </Reveal>
        <Reveal delay={100}>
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
        </Reveal>
      </Section>

      <Section id="contact">
        <div className="mx-auto max-w-3xl">
          <Reveal>
            <SectionHead title={t("contact.title")} sub={t("contact.sub")} />
          </Reveal>
          <Reveal delay={100}>
            <ContactForm />
          </Reveal>
        </div>
      </Section>

      <Section className="pb-24 text-center">
        <h2 className="title-1 mx-auto max-w-2xl text-balance">
          <SplitText text={t("final.title")} stagger={70} />
        </h2>
        <Reveal delay={400} className="mt-8">
          <ButtonLink href="/map">{t("final.cta")}</ButtonLink>
        </Reveal>
      </Section>
    </>
  );
}
