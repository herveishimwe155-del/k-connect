"use client";
import { routeFareRange } from "@/core/fares.ts";
import { useState } from "react";
import { bandAt, headwayMin, kigaliSeconds } from "@/core/service.ts";
import { useNow } from "@/lib/fleet.ts";
import { fmtFareRange } from "@/lib/format.ts";
import { useApp, useT } from "@/lib/store.ts";
import { IconChevron } from "../icons.tsx";
import { norm } from "../SearchOverlay.tsx";
import { Card, RouteChip, RowLink, SectionTitle } from "../ui.tsx";
import { Loading, SheetHeader, useFocus } from "./common.tsx";

export default function RoutesSheet() {
  const t = useT();
  const ix = useApp((s) => s.net);
  const [q, setQ] = useState("");
  const now = useNow(60000);
  useFocus({ kind: "none" });
  if (!ix) return <Loading />;

  const band = bandAt(kigaliSeconds(now));
  const nq = norm(q);
  const routes = ix.net.routes.filter((r) => !nq || r.ref.startsWith(nq) || norm(r.name).includes(nq) || norm(r.operator).includes(nq));
  const operators = [...new Set(routes.map((r) => r.operator))];

  return (
    <div className="pb-4">
      <SheetHeader title={t("routes.title")} />
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t("routes.filter")}
        aria-label={t("routes.filter")}
        className="h-11 w-full rounded-xl bg-card px-3.5 text-[16px] outline-none focus:ring-2 focus:ring-brand"
      />
      {operators.map((op) => (
        <section key={op}>
          <SectionTitle>{op}</SectionTitle>
          <Card className="divide-y divide-line overflow-hidden">
            {routes
              .filter((r) => r.operator === op)
              .map((r) => {
                const hw = headwayMin(r.headway, band);
                return (
                  <RowLink key={r.ref} href={`/route/${r.ref}`}>
                    <RouteChip route={r} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{r.name}</div>
                      <div className="text-xs text-muted">
                        {fmtFareRange(t, routeFareRange(ix.patternList.filter((g) => g.pattern.ref === r.ref)))}
                        {hw ? ` · ${t("common.every", { n: hw })}` : ""}
                      </div>
                    </div>
                    <IconChevron size={16} className="text-faint" />
                  </RowLink>
                );
              })}
          </Card>
        </section>
      ))}
    </div>
  );
}
