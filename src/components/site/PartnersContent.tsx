"use client";
import { useSiteT } from "@/site/i18n/index.ts";
import { IconCheck, IconDownload, IconSignal } from "../icons.tsx";
import ContactForm from "./ContactForm.tsx";
import { ButtonLink, Container, Eyebrow, IconTile, PhotoHero, Section, SectionHead, TiltCard } from "./parts.tsx";

function List({ title, keys, tone }: { title: string; keys: string[]; tone: "brand" | "live" }) {
  return (
    <TiltCard className="h-full p-6 sm:p-8">
      <h2 className="text-2xl font-medium tracking-tight">{title}</h2>
      <ul className="mt-5 space-y-4">
        {keys.map((text) => (
          <li key={text} className="flex items-start gap-3">
            <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white ${tone === "live" ? "bg-live" : "bg-brand"}`}>
              <IconCheck size={15} />
            </span>
            <span className="text-pretty">{text}</span>
          </li>
        ))}
      </ul>
    </TiltCard>
  );
}

export default function PartnersContent() {
  const { t } = useSiteT();
  return (
    <>
      <PhotoHero>
        <Container className="relative pt-14 pb-20 text-center md:pt-28 md:pb-24">
          <Eyebrow>{t("part.eyebrow")}</Eyebrow>
          <h1 className="mx-auto mt-6 max-w-4xl text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:text-7xl">{t("part.title")}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted sm:text-xl">{t("part.body")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="#contact">{t("part.contact")}</ButtonLink>
            <ButtonLink href="/map" variant="secondary">
              {t("nav.open")}
            </ButtonLink>
          </div>
        </Container>
      </PhotoHero>

      <Section className="pt-4!">
        <div className="grid gap-4 md:grid-cols-2">
          <List title={t("part.ask.title")} keys={[t("part.ask.1"), t("part.ask.2"), t("part.ask.3")]} tone="brand" />
          <List title={t("part.get.title")} keys={[t("part.get.1"), t("part.get.2"), t("part.get.3"), t("part.get.4")]} tone="live" />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="glass flex flex-col gap-4 rounded-[26px] p-6 sm:p-8">
            <IconTile>
              <IconDownload size={22} />
            </IconTile>
            <h2 className="text-2xl font-medium tracking-tight">{t("part.open.title")}</h2>
            <p className="text-pretty text-muted">{t("part.open.body")}</p>
            <div>
              <ButtonLink href="/gtfs/k-connect-gtfs.zip" variant="secondary" download>
                <IconDownload size={18} />
                {t("part.open.cta")}
              </ButtonLink>
            </div>
          </div>
          <div className="glass flex flex-col gap-4 rounded-[26px] p-6 sm:p-8">
            <IconTile tone="demo">
              <IconSignal size={22} />
            </IconTile>
            <h2 className="text-2xl font-medium tracking-tight">{t("part.demo.title")}</h2>
            <p className="text-pretty text-muted">{t("part.demo.body")}</p>
          </div>
        </div>
      </Section>

      <Section id="contact">
        <div className="mx-auto max-w-3xl">
          <SectionHead title={t("part.contact")} sub={t("contact.sub")} />
          <ContactForm kind="partner" />
        </div>
      </Section>
    </>
  );
}
