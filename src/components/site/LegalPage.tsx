import type { ReactNode } from "react";

/** Plain, readable layout for the privacy and terms pages (English). */
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-4 pt-12 pb-20 sm:pt-16">
      <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
      <p className="mt-3 text-sm text-faint">Last updated: {updated}</p>
      <div className="mt-10 space-y-8 text-[17px] leading-relaxed text-pretty [&_a]:font-semibold [&_a]:text-brand [&_a]:underline [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:tracking-tight [&_li]:mt-1.5 [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:pl-6">
        {children}
      </div>
    </article>
  );
}
