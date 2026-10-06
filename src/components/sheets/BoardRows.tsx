"use client";
import type { BoardRow } from "@/core/board.ts";
import { fmtEta } from "@/lib/format.ts";
import { useT } from "@/lib/store.ts";
import { IconChevron } from "../icons.tsx";
import { CrowdBadge, KindTag, Minutes, RouteChip, RowLink } from "../ui.tsx";

/** One line per route/direction at a stop: live minutes, or how often it usually comes. */
export function BoardRowItem({ row, compact = false }: { row: BoardRow; compact?: boolean }) {
  const t = useT();
  const g = row.pattern;
  const first = row.arrivals[0];
  const next = row.arrivals.slice(1);
  const href = first ? `/bus/${encodeURIComponent(first.vehicle.id)}` : `/route/${g.pattern.ref}?dir=${g.pattern.id}`;
  return (
    <RowLink href={href} className={compact ? "min-h-12 py-2" : ""}>
      <RouteChip route={g.route} />
      <div className="min-w-0 flex-1">
        <div className="truncate font-bold">→ {g.pattern.to}</div>
        {!compact && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
            {first ? (
              <>
                <KindTag v={first.vehicle} />
                <CrowdBadge c={first.vehicle.crowding} />
                {next.length > 0 && <span className="tabular">+ {next.map((a) => fmtEta(t, a.seconds)).join(", ")}</span>}
              </>
            ) : (
              <span>{row.headway ? t("common.noLive") : t("common.closed")}</span>
            )}
          </div>
        )}
      </div>
      <div className="shrink-0 text-right">
        {first ? (
          <Minutes seconds={first.seconds} kind={first.vehicle.kind} />
        ) : (
          <span className="text-sm font-semibold text-muted tabular">{row.headway ? t("common.every", { n: row.headway }) : "—"}</span>
        )}
      </div>
      <IconChevron size={16} className="shrink-0 text-faint" />
    </RowLink>
  );
}
