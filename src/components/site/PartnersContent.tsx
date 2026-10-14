"use client";
import { useSiteT } from "@/site/i18n/index.ts";
import { IconCheck, IconDownload, IconSignal } from "../icons.tsx";
import ContactForm from "./ContactForm.tsx";
import { Reveal, SplitText, Tilt } from "./motion.tsx";
import { ButtonLink, Container, Eyebrow, IconTile, PageHero, Section, SectionHead } from "./parts.tsx";

function List({ title, keys, tone }: { title: string; keys: string[]; tone: "brand" | "live" }) {
  return (
    <Tilt className="panel h-full rounded-[20px] p-6 sm:p-8">
      <h2 className="title-2">{title}</h2>
      <ul className="mt-5 space-y-4">
        {keys.map((text) => (
          <li key={text} className="flex items-start gap-3">
            <IconCheck size={20} className={`mt-0.5 shrink-0 ${tone === "live" ? "text-live" : "text-brand"}`} />
            <span className="leading-relaxed text-pretty">{text}</span>
          </li>
        ))}
      </ul>
    </Tilt>
  );
}

export default function PartnersContent() {
  const { t } = useSiteT();
  return (
    <>
      <PageHero>
        <Container className="pt-10 pb-10 sm:pt-16">
          <Reveal>
            <Eyebrow>{t("part.eyebrow")}</Eyebrow>
          </Reveal>
          <h1 className="display mt-4 max-w-4xl text-balance">
            <SplitText text={t("part.title")} delay={100} />
          </h1>
          <Reveal delay={400}>
            <p className="mt-5 max-w-2xl text-xl leading-relaxed text-pretty text-muted">{t("part.body")}</p>
          </Reveal>
          <Reveal delay={550} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
            <ButtonLink href="#contact">{t("part.contact")}</ButtonLink>
            <ButtonLink href="/map" variant="link">
              {t("nav.open")}
            </ButtonLink>
            <ButtonLink href="/security" variant="link">
              {t("part.security")}
            </ButtonLink>
          </Reveal>
        </Container>
      </PageHero>

      <Section className="pt-4!">
        <div className="grid gap-4 md:grid-cols-2">
          <List title={t("part.ask.title")} keys={[t("part.ask.1"), t("part.ask.2"), t("part.ask.3")]} tone="brand" />
          <List title={t("part.get.title")} keys={[t("part.get.1"), t("part.get.2"), t("part.get.3"), t("part.get.4")]} tone="live" />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="panel flex flex-col gap-3 rounded-[20px] p-6 sm:p-8">
            <IconTile>
              <IconDownload size={22} />
            </IconTile>
            <h2 className="title-2">{t("part.open.title")}</h2>
            <p className="leading-relaxed text-pretty text-muted">{t("part.open.body")}</p>
            <div>
              <ButtonLink href="/gtfs/k-connect-gtfs.zip" variant="secondary" download>
                <IconDownload size={18} />
                {t("part.open.cta")}
              </ButtonLink>
            </div>
          </div>
          <div className="panel flex flex-col gap-3 rounded-[20px] p-6 sm:p-8">
            <IconTile tone="demo">
              <IconSignal size={22} />
            </IconTile>
            <h2 className="title-2">{t("part.demo.title")}</h2>
            <p className="leading-relaxed text-pretty text-muted">{t("part.demo.body")}</p>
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
