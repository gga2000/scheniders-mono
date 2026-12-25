"use client";

import { useState } from "react";
import { IconTile } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { BellRow, ROW_BUTTON, RowFrame } from "./bell-row";
import type { BellRow as Row } from "./bell-rows";
import type { BellRetry } from "./use-bell-waiting";

/** The bell's rows, and in its own row each check that could not be read. */
export function BellList({ rows, failures, onLeave }: { rows: Row[]; failures: BellRetry[]; onLeave: () => void }) {
  const t = useT();
  const [shown, setShown] = useState<string | null>(null);
  if (rows.length + failures.length === 0) return null;
  return (
    <ul className="divide-y divide-[var(--card-border)]">
      {rows.map((row) => (
        <BellRow key={row.key} row={row} shown={shown === row.key} onShow={() => setShown(shown === row.key ? null : row.key)} onLeave={onLeave} />
      ))}
      {failures.map((failure) => (
        <li key={failure.source} role="alert">
          <RowFrame
            mark={<IconTile icon={failure.icon} tone="red" />}
            action={
              <button type="button" onClick={failure.retry} disabled={failure.retrying} className={ROW_BUTTON}>
                {failure.retrying ? t("Loading", "دا نحمّل…") : t("Try again", "جرّب مرة ثانية")}
              </button>
            }
          >
            <p className="text-sm font-semibold leading-snug text-[var(--ink-red)]">{t(`Could not check ${failure.what}`, `ما كدرنا نشوف ${failure.what}`)}</p>
            <p className="mt-0.5 text-[13px] text-foreground/70">
              {failure.kept
                ? t("The number here is from the last time it answered.", "الرقم هنا من آخر مرة جاوب.")
                : t("Something may wait there.", "يمكن اكو شي ينتظر هناك.")}
            </p>
          </RowFrame>
        </li>
      ))}
    </ul>
  );
}
