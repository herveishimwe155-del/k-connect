"use client";
import Image from "next/image";
import { useSiteT } from "@/site/i18n/index.ts";
import { IconCheck, IconDownload } from "../icons.tsx";
import ContactForm from "./ContactForm.tsx";
import { ButtonLink, Container, Eyebrow, Faq, PageHero, Section, SectionHead, Tile } from "./parts.tsx";

export default function DriversContent() {
  const { t } = useSiteT();
  return (
    <>
      <PageHero>
        <Container className="grid items-center gap-12 pt-10 pb-6 sm:pt-16 md:grid-cols-[1.1fr_0.9fr]">
          <div>
            <Eyebrow>{t("cond.eyebrow")}</Eyebrow>
            <h1 className="display mt-4 text-balance">{t("cond.title")}</h1>
            <p className="mt-5 max-w-xl text-xl leading-relaxed text-pretty text-muted">{t("cond.body")}</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <ButtonLink href="/driver">{t("cond.open")}</ButtonLink>
              <ButtonLink href="/agent" variant="secondary">
                {t("cond.openAgent")}
              </ButtonLink>
              <ButtonLink href="#contact" variant="link">
                {t("cond.ask")}
              </ButtonLink>
            </div>
          </div>
          <Tile className="p-6 sm:p-8">
            <h2 className="title-2">{t("cond.need.title")}</h2>
            <ul className="mt-5 space-y-4">
              {(["cond.need.1", "cond.need.2", "cond.need.3", "cond.need.4"] as const).map((k) => (
                <li key={k} className="flex items-start gap-3">
                  <IconCheck size={20} className="mt-0.5 shrink-0 text-live" />
                  <span className="leading-relaxed">{t(k)}</span>
                </li>
              ))}
            </ul>
          </Tile>
        </Container>
      </PageHero>

      <Section>
        <SectionHead title={t("cond.steps.title")} />
        <ol className="panel divide-y divide-line rounded-[20px]">
          {(["cond.step.1", "cond.step.2", "cond.step.3", "cond.step.4", "cond.step.5"] as const).map((k, i) => (
            <li key={k} className="flex items-baseline gap-4 px-5 py-4 sm:px-6">
              <span className="headline w-5 shrink-0 text-brand tabular">{i + 1}</span>
              <span className="text-lg leading-relaxed text-pretty">{t(k)}</span>
            </li>
          ))}
        </ol>
      </Section>

      <Section>
        <SectionHead title={t("agent.title")} />
        <ol className="grid gap-8 md:grid-cols-3">
          {(["agent.1", "agent.2", "agent.3"] as const).map((k, i) => (
            <li key={k} className="border-t border-line pt-5">
              <span className="headline text-brand tabular">{i + 1}</span>
              <p className="mt-2 text-lg leading-relaxed text-pretty">{t(k)}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section>
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <h2 className="title-1">{t("cond.sheet.title")}</h2>
            <p className="mt-3 text-lg leading-relaxed text-pretty text-muted">{t("cond.sheet.body")}</p>
            <div className="mt-6">
              <ButtonLink href="/site/k-connect-driver-sheet.pdf" download>
                <IconDownload size={18} />
                {t("cond.sheet.cta")}
              </ButtonLink>
            </div>
          </div>
          <a href="/site/k-connect-driver-sheet.pdf" download className="block">
            <Image
              src="/site/driver-sheet.webp"
              alt={t("cond.sheet.title")}
              width={1000}
              height={1414}
              unoptimized
              className="mx-auto h-auto w-full max-w-md rounded-[12px] bg-white shadow-[0_30px_60px_-40px_rgb(0_0_0/0.5)] ring-1 ring-black/10"
            />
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
