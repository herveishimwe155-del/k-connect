"use client";
import Image from "next/image";
import { useSiteT } from "@/site/i18n/index.ts";
import { IconCheck, IconDownload } from "../icons.tsx";
import ContactForm from "./ContactForm.tsx";
import { ButtonLink, Container, Eyebrow, Faq, PhotoHero, Section, SectionHead, TiltCard } from "./parts.tsx";

export default function DriversContent() {
  const { t } = useSiteT();
  return (
    <>
      <PhotoHero>
        <Container className="grid items-center gap-12 pt-12 pb-16 md:grid-cols-[1.1fr_0.9fr] md:pt-24 md:pb-24">
          <div>
            <Eyebrow>{t("cond.eyebrow")}</Eyebrow>
            <h1 className="mt-6 text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:text-7xl">{t("cond.title")}</h1>
            <p className="mt-5 max-w-xl text-lg text-pretty text-muted sm:text-xl">{t("cond.body")}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink href="/conductor">{t("cond.open")}</ButtonLink>
              <ButtonLink href="/agent" variant="secondary">
                {t("cond.openAgent")}
              </ButtonLink>
              <ButtonLink href="#contact" variant="secondary">
                {t("cond.ask")}
              </ButtonLink>
            </div>
          </div>
          <TiltCard className="rise p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-tight">{t("cond.need.title")}</h2>
            <ul className="mt-5 space-y-4">
              {(["cond.need.1", "cond.need.2", "cond.need.3", "cond.need.4"] as const).map((k) => (
                <li key={k} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-live text-white">
                    <IconCheck size={15} />
                  </span>
                  <span className="text-base font-medium">{t(k)}</span>
                </li>
              ))}
            </ul>
          </TiltCard>
        </Container>
      </PhotoHero>

      <Section>
        <SectionHead title={t("cond.steps.title")} />
        <ol className="mx-auto grid max-w-4xl gap-3">
          {(["cond.step.1", "cond.step.2", "cond.step.3", "cond.step.4", "cond.step.5"] as const).map((k, i) => (
            <li key={k} className="glass flex items-center gap-4 rounded-[22px] p-4 sm:p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-brand-ink tabular">{i + 1}</span>
              <span className="text-base font-medium text-pretty sm:text-lg">{t(k)}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section>
        <SectionHead title={t("agent.title")} />
        <div className="grid gap-4 md:grid-cols-3">
          {(["agent.1", "agent.2", "agent.3"] as const).map((k, i) => (
            <TiltCard key={k} className="p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-lg font-bold text-brand-ink tabular">{i + 1}</span>
              <p className="mt-4 text-base font-medium text-pretty">{t(k)}</p>
            </TiltCard>
          ))}
        </div>
      </Section>

      <Section>
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <h2 className="text-4xl font-medium tracking-tight">{t("cond.sheet.title")}</h2>
            <p className="mt-3 text-lg text-pretty text-muted">{t("cond.sheet.body")}</p>
            <div className="mt-6">
              <ButtonLink href="/site/k-connect-driver-sheet.pdf" download>
                <IconDownload size={18} />
                {t("cond.sheet.cta")}
              </ButtonLink>
            </div>
          </div>
          <a href="/site/k-connect-driver-sheet.pdf" download className="glass block overflow-hidden rounded-[26px] p-2 transition-transform duration-500 [transform:perspective(1400px)_rotateY(-8deg)] hover:[transform:none]">
            <Image src="/site/driver-sheet.webp" alt={t("cond.sheet.title")} width={1000} height={1414} unoptimized className="h-auto w-full rounded-[20px] bg-white" />
          </a>
        </div>
      </Section>

      <Section>
        <SectionHead title={t("faq.title")} />
        <Faq
          items={[
            { q: t("cond.faq.drive.q"), a: t("cond.faq.drive.a") },
            { q: t("cond.faq.cost.q"), a: t("cond.faq.cost.a") },
            { q: t("cond.faq.lock.q"), a: t("cond.faq.lock.a") },
            { q: t("cond.faq.who.q"), a: t("cond.faq.who.a") },
          ]}
        />
      </Section>

      <Section id="contact">
        <div className="mx-auto max-w-3xl">
          <SectionHead title={t("cond.ask")} sub={t("contact.sub")} />
          <ContactForm kind="conductor" />
        </div>
      </Section>
    </>
  );
}
