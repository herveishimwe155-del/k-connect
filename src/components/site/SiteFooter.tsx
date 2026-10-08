"use client";
import Link from "next/link";
import { useSiteT } from "@/site/i18n/index.ts";
import BrandMark from "../BrandMark.tsx";

const YEAR = new Date().getFullYear();

export default function SiteFooter() {
  const { t } = useSiteT();
  const cols: { title: string; links: { href: string; label: string; download?: boolean }[] }[] = [
    {
      title: t("footer.app"),
      links: [
        { href: "/map", label: t("nav.map") },
        { href: "/plan", label: t("hero.plan") },
        { href: "/routes", label: t("footer.allRoutes") },
      ],
    },
    {
      title: t("footer.about"),
      links: [
        { href: "/#how", label: t("nav.how") },
        { href: "/conductors", label: t("nav.conductors") },
        { href: "/partners", label: t("nav.partners") },
        { href: "/#contact", label: t("nav.contact") },
      ],
    },
    {
      title: "K-connect",
      links: [
        { href: "/privacy", label: t("footer.privacy") },
        { href: "/terms", label: t("footer.terms") },
        { href: "/gtfs/k-connect-gtfs.zip", label: t("footer.gtfs"), download: true },
      ],
    },
  ];
  return (
    <footer className="glass mt-8 rounded-none border-x-0 border-b-0">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <BrandMark size={36} />
            <span className="text-lg font-extrabold tracking-tight">K-connect</span>
          </div>
          <p className="mt-3 text-sm text-muted">{t("footer.tagline")}</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h3 className="text-xs font-bold tracking-wider text-faint uppercase">{c.title}</h3>
            <ul className="mt-3 space-y-2">
              {c.links.map((l) => (
                <li key={l.href}>
                  {l.download ? (
                    <a href={l.href} download className="text-sm font-medium text-muted hover:text-text">
                      {l.label}
                    </a>
                  ) : (
                    <Link href={l.href} className="text-sm font-medium text-muted hover:text-text">
                      {l.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto max-w-6xl space-y-1 px-4 py-6 text-xs text-faint">
          <p>{t("footer.independent")}</p>
          <p>{t("footer.credits")}</p>
          <p>© {YEAR} K-connect</p>
        </div>
      </div>
    </footer>
  );
}
