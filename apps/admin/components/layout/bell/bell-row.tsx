"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { IconTile } from "@/components/shared/kit";
import { BillingCheckAlert } from "@/components/shared/billing-check-alert";
import { PrimeLinkRequestsSection } from "@/components/shared/prime-link-requests-section";
import { useT } from "@/lib/console-lang";
import { cn } from "@/lib/utils";
import type { BellRow as Row } from "./bell-rows";

/** The one button of a bell row. */
export const ROW_BUTTON =
  "inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/5 disabled:text-foreground/60";

/** A bell row's frame: its mark, its words, its button. */
export function RowFrame({ mark, children, action }: { mark: ReactNode; children: ReactNode; action: ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      {mark}
      <div className="min-w-0 flex-1 self-center">{children}</div>
      {action}
    </div>
  );
}

/** One kind of work that waits, and the way to it: Open leads to its place, Show unfolds it here. */
export function BellRow({ row, shown, onShow, onLeave }: { row: Row; shown: boolean; onShow: () => void; onLeave: () => void }) {
  const t = useT();
  return (
    <li>
      <RowFrame
        mark={<IconTile icon={row.icon} tone={row.tone} />}
        action={
          row.href ? (
            <Link href={row.href} onClick={onLeave} aria-label={`${t("Open", "افتح")}: ${row.title}`} className={ROW_BUTTON}>
              {t("Open", "افتح")}
            </Link>
          ) : (
            <button type="button" onClick={onShow} aria-expanded={shown} aria-label={`${shown ? t("Hide", "ضم") : t("Show", "شوف")}: ${row.title}`} className={ROW_BUTTON}>
              {shown ? t("Hide", "ضم") : t("Show", "شوف")}
              <ChevronDown className={cn("h-4 w-4", shown && "rotate-180")} aria-hidden="true" />
            </button>
          )
        }
      >
        <p className="text-sm font-semibold leading-snug text-foreground">{row.title}</p>
        {row.facts && (
          <div className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-[13px] text-foreground/70">
            {row.facts.map((fact, i) => (
              <span key={i} className={cn("flex items-baseline gap-1.5", i === (row.facts?.length ?? 0) - 1 ? "min-w-0" : "max-w-[60%] shrink-0")}>
                {i > 0 && <span aria-hidden="true">·</span>}
                <span className="name-dir min-w-0 truncate tabular-nums" title={fact}>
                  {fact}
                </span>
              </span>
            ))}
          </div>
        )}
        {row.notes?.map((note) => (
          <p key={note} className="mt-0.5 break-words text-[13px] text-foreground/70">
            {note}
          </p>
        ))}
      </RowFrame>
      {shown && row.unfolds && (
        <div className="mx-4 mb-3 overflow-hidden rounded-xl border border-[var(--card-border)] bg-foreground/[0.02]">
          {row.unfolds.kind === "prime" ? (
            <PrimeLinkRequestsSection requests={row.unfolds.requests} />
          ) : (
            <BillingCheckAlert check={row.unfolds.check} onOpen={onLeave} />
          )}
        </div>
      )}
    </li>
  );
}
