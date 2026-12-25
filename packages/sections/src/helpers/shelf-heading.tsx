import type { ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { readingRowClass, readingTextClass } from "./reading";
import { cn } from "./utils";

/** The heading of a finding section: title and line on the reading side, an
 *  optional small action at the other end (beside the title on a computer,
 *  where that end is far away). */
export function ShelfHeading({ title, sub, action, locale }: { title: string; sub?: string; action?: ReactNode; locale: LocaleCode }) {
  return (
    <div className={cn("mb-3 flex items-end justify-between gap-3 lg:justify-start lg:gap-5", readingRowClass(locale))}>
      <div className={cn("min-w-0", readingTextClass(locale))}>
        <h2 data-i18n-field="heading_i18n" className="font-bk-display text-bk-chapter font-black text-bk-ink text-balance">{title}</h2>
        {sub ? <p className="mt-0.5 font-bk-body text-sm text-bk-ink-soft">{sub}</p> : null}
      </div>
      {action}
    </div>
  );
}
