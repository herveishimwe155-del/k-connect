"use client";
import { useSiteT } from "@/site/i18n/index.ts";
import { IconCheck, IconDownload, IconSignal } from "../icons.tsx";
import ContactForm from "./ContactForm.tsx";
import { ButtonLink, Container, Eyebrow, IconTile, Section, SectionHead } from "./parts.tsx";

function List({ title, keys, tone }: { title: string; keys: string[]; tone: "brand" | "live" }) {
  return (
    <div className="rounded-3xl border border-line bg-surface p-6 sm:p-8">
      <h2 className="text-2xl font-extrabold tracking-tight">{title}</h2>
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
    </div>
  );
}

export default function PartnersContent() {
  const { t } = useSiteT();
  return (
    <>
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-no-repeat opacity-[0.18] [background-position:center_top_-80px] [background-size:1100px] dark:opacity-25"
          style={{ backgroundImage: "url(/site/network.svg)" }}
        />
        <Container className="relative pt-12 pb-16 text-center md:pt-24 md:pb-20">
          <Eyebrow>{t("part.eyebrow")}</Eyebrow>
          <h1 className="mx-auto mt-5 max-w-4xl text-5xl leading-[1.04] font-extrabold tracking-tight text-balance sm:text-6xl">{t("part.title")}</h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted sm:text-xl">{t("part.body")}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <ButtonLink href="#contact">{t("part.contact")}</ButtonLink>
            <ButtonLink href="/map" variant="secondary">
              {t("nav.open")}
            </ButtonLink>
          </div>
        </Container>
      </section>

      <Section className="pt-4!">
        <div className="grid gap-4 md:grid-cols-2">
          <List title={t("part.ask.title")} keys={[t("part.ask.1"), t("part.ask.2"), t("part.ask.3")]} tone="brand" />
          <List title={t("part.get.title")} keys={[t("part.get.1"), t("part.get.2"), t("part.get.3"), t("part.get.4")]} tone="live" />
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-6 sm:p-8">
            <IconTile>
              <IconDownload size={22} />
            </IconTile>
            <h2 className="text-2xl font-extrabold tracking-tight">{t("part.open.title")}</h2>
            <p className="text-pretty text-muted">{t("part.open.body")}</p>
            <div>
              <ButtonLink href="/gtfs/k-connect-gtfs.zip" variant="secondary" download>
                <IconDownload size={18} />
                {t("part.open.cta")}
              </ButtonLink>
            </div>
          </div>
          <div className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-6 sm:p-8">
            <IconTile tone="demo">
              <IconSignal size={22} />
            </IconTile>
            <h2 className="text-2xl font-extrabold tracking-tight">{t("part.demo.title")}</h2>
            <p className="text-pretty text-muted">{t("part.demo.body")}</p>
          </div>
        </div>
      </Section>

      <Section id="contact" tone="surface">
        <div className="mx-auto max-w-3xl">
          <SectionHead title={t("part.contact")} sub={t("contact.sub")} />
          <ContactForm kind="partner" />
        </div>
      </Section>
    </>
  );
}
