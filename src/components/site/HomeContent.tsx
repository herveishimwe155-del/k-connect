"use client";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useFleet } from "@/lib/fleet.ts";
import { useSiteT } from "@/site/i18n/index.ts";
import { IconBell, IconBus, IconClock, IconDownload, IconLayers, IconPark, IconPhone, IconRoute, IconSignal, IconTicket, IconUsers } from "../icons.tsx";
import ContactForm from "./ContactForm.tsx";
import { ButtonLink, Container, Eyebrow, Faq, IconTile, PhoneShot, Section, SectionHead } from "./parts.tsx";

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
    <span className="inline-flex items-center gap-2 rounded-full bg-live-soft px-3 py-1.5 text-sm font-bold text-live">
      <span className="live-dot" />
      {t("hero.liveNow", { n: fleet.live.length })}
    </span>
  );
}

function Feature({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-6 transition-shadow hover:shadow-sheet">
      <IconTile>{icon}</IconTile>
      <h3 className="mt-4 text-lg font-bold">{title}</h3>
      <p className="mt-1.5 text-pretty text-muted">{body}</p>
    </div>
  );
}

/** The bus pills exactly as they look on the map: solid for LIVE, dashed for DEMO. */
function BusPill({ kind }: { kind: "live" | "demo" }) {
  return kind === "live" ? (
    <span className="inline-flex h-8 min-w-14 items-center justify-center rounded-full border-2 border-white bg-[#12823b] px-3 text-sm font-extrabold text-white shadow">
      302
    </span>
  ) : (
    <span className="inline-flex h-8 min-w-14 items-center justify-center rounded-full border-2 border-dashed border-[#12823b] bg-surface px-3 text-sm font-extrabold text-[#12823b]">
      302
    </span>
  );
}

export default function HomeContent({ stats }: { stats: NetworkStats }) {
  const { t } = useSiteT();

  return (
    <>
      <OpenInstalledAppOnMap />

      {/* hero: the real Kigali network as a backdrop */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-no-repeat opacity-[0.22] [background-position:right_-260px_top_-40px] [background-size:1150px] max-md:[background-position:center_top_-120px] max-md:[background-size:900px] dark:opacity-30"
          style={{ backgroundImage: "url(/site/network.svg)" }}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-bg" aria-hidden />
        <Container className="relative grid items-center gap-12 pt-10 pb-14 md:grid-cols-[1.15fr_0.85fr] md:pt-20 md:pb-24">
          <div>
            <Eyebrow>
              <span className="h-2 w-2 rounded-full bg-sun" />
              {t("hero.eyebrow")}
            </Eyebrow>
            <h1 className="mt-5 text-5xl leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-7xl">{t("hero.title")}</h1>
            <p className="mt-5 max-w-xl text-lg text-pretty text-muted sm:text-xl">{t("hero.body")}</p>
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
          <div className="flex justify-center md:justify-end">
            <PhoneShot src="/site/phone-map.webp" alt={t("hero.shotAlt")} priority className="rotate-[2deg]" />
          </div>
        </Container>
        <Container className="relative pb-6">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-4">
            {[
              [stats.routes, t("stats.routes")],
              [stats.stops, t("stats.stops")],
              [stats.parks, t("stats.parks")],
              [4, t("stats.langs")],
            ].map(([n, label]) => (
              <div key={String(label)} className="bg-surface px-5 py-5 text-center">
                <dt className="sr-only">{label}</dt>
                <dd className="text-3xl font-extrabold tracking-tight text-brand tabular">{n}</dd>
                <dd className="text-sm font-semibold text-muted">{label}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      <Section>
        <SectionHead title={t("feat.title")} sub={t("feat.sub")} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Feature icon={<IconBus size={22} />} title={t("feat.live.t")} body={t("feat.live.b")} />
          <Feature icon={<IconClock size={22} />} title={t("feat.minutes.t")} body={t("feat.minutes.b")} />
          <Feature icon={<IconPark size={22} />} title={t("feat.parks.t")} body={t("feat.parks.b")} />
          <Feature icon={<IconRoute size={22} />} title={t("feat.plan.t")} body={t("feat.plan.b")} />
          <Feature icon={<IconBell size={22} />} title={t("feat.alerts.t")} body={t("feat.alerts.b")} />
          <Feature icon={<IconTicket size={22} />} title={t("feat.fares.t")} body={t("feat.fares.b")} />
          <Feature icon={<IconLayers size={22} />} title={t("feat.views.t")} body={t("feat.views.b")} />
          <Feature icon={<IconSignal size={22} />} title={t("feat.light.t")} body={t("feat.light.b")} />
        </div>
      </Section>

      <Section id="how" tone="surface">
        <SectionHead title={t("how.title")} sub={t("how.sub")} />
        <ol className="grid gap-4 md:grid-cols-3">
          {([
            [<IconPhone key="i" size={22} />, t("how.1.t"), t("how.1.b")],
            [<IconUsers key="i" size={22} />, t("how.2.t"), t("how.2.b")],
            [<IconBus key="i" size={22} />, t("how.3.t"), t("how.3.b")],
          ] as const).map(([icon, title, body], i) => (
            <li key={title} className="relative rounded-3xl border border-line bg-bg p-6">
              <span className="absolute top-5 right-6 text-5xl font-extrabold text-line tabular" aria-hidden>
                {i + 1}
              </span>
              <IconTile>{icon}</IconTile>
              <h3 className="mt-4 text-lg font-bold">{title}</h3>
              <p className="mt-1.5 text-pretty text-muted">{body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-12 rounded-3xl border border-line bg-bg p-6 sm:p-8">
          <h3 className="text-2xl font-extrabold tracking-tight">{t("honest.title")}</h3>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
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
        <figure className="overflow-hidden rounded-3xl border border-line bg-surface shadow-sheet">
          <Image src="/site/desktop-3d.webp" alt={t("shots.3d")} width={1440} height={900} unoptimized className="h-auto w-full" />
          <figcaption className="px-5 py-4 text-sm font-semibold text-muted">{t("shots.3d")}</figcaption>
        </figure>
        <div className="mt-10 grid justify-items-center gap-10 sm:grid-cols-3">
          {(
            [
              ["/site/phone-stop.webp", t("shots.stop")],
              ["/site/phone-park.webp", t("shots.park")],
              ["/site/phone-plan.webp", t("shots.plan")],
            ] as const
          ).map(([src, caption]) => (
            <figure key={src} className="flex max-w-[300px] flex-col items-center">
              <PhoneShot src={src} alt={caption} />
              <figcaption className="mt-4 text-center text-sm font-semibold text-pretty text-muted">{caption}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section tone="surface">
        <SectionHead title={t("install.title")} sub={t("install.sub")} />
        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
          {(
            [
              [t("install.android.t"), t("install.android.b")],
              [t("install.iphone.t"), t("install.iphone.b")],
            ] as const
          ).map(([title, body]) => (
            <div key={title} className="flex gap-4 rounded-3xl border border-line bg-bg p-6">
              <IconTile>
                <IconDownload size={22} />
              </IconTile>
              <div>
                <h3 className="text-lg font-bold">{title}</h3>
                <p className="mt-1 text-pretty text-muted">{body}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section>
        <div className="grid gap-4 md:grid-cols-2">
          <Link href="/conductors" className="group rounded-3xl bg-brand p-8 text-brand-ink transition hover:brightness-110">
            <IconBus size={32} />
            <h3 className="mt-6 text-2xl font-extrabold tracking-tight">{t("aud.cond.t")}</h3>
            <p className="mt-2 max-w-md text-pretty opacity-90">{t("aud.cond.b")}</p>
            <span className="mt-6 inline-flex items-center gap-2 font-bold underline-offset-4 group-hover:underline">{t("aud.cond.cta")} →</span>
          </Link>
          <Link href="/partners" className="group rounded-3xl border border-line bg-surface p-8 transition hover:shadow-sheet">
            <span className="text-brand">
              <IconRoute size={32} />
            </span>
            <h3 className="mt-6 text-2xl font-extrabold tracking-tight">{t("aud.part.t")}</h3>
            <p className="mt-2 max-w-md text-pretty text-muted">{t("aud.part.b")}</p>
            <span className="mt-6 inline-flex items-center gap-2 font-bold text-brand underline-offset-4 group-hover:underline">{t("aud.part.cta")} →</span>
          </Link>
        </div>
      </Section>

      <Section tone="surface">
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

      <section className="bg-brand text-brand-ink">
        <Container className="flex flex-col items-start justify-between gap-6 py-14 md:flex-row md:items-center">
          <h2 className="max-w-xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{t("final.title")}</h2>
          <Link
            href="/map"
            className="inline-flex h-14 items-center gap-2 rounded-full bg-white px-8 text-lg font-bold text-[#0072bb] shadow-lg transition hover:brightness-95"
          >
            <span className="live-dot" />
            {t("final.cta")}
          </Link>
        </Container>
      </section>
    </>
  );
}
