"use client";

import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { resolveI18n } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass } from "@scheniders/sections/helpers/reading";
import { SOFT_CARD, SOFT_PRIMARY } from "@scheniders/sections/helpers/soft-commerce";
import { ORDER_ENDPOINT, warmOrderRoute } from "@scheniders/sections/helpers/submit-order";
import { useEarlyTap } from "@scheniders/sections/helpers/use-early-tap";
import { cn } from "@scheniders/sections/helpers/utils";
import { whenIdle } from "@scheniders/sections/helpers/when-idle";
import type { ReorderSheet } from "./reorder-sheet";
import { R } from "./strings";

/** The sheet brings the whole order step with it, so a page only ever pays for its card. */
const loadSheet = () => import("./reorder-sheet").then((m) => m.ReorderSheet);

/** The card around what the server says in it (`children`): the button, the sheet it opens, and what is left once the phone forgot its customer. */
export function ReorderOpener({ className, children, ...order }: Omit<ComponentProps<typeof ReorderSheet>, "open" | "onClose" | "onForgotten"> & { className: string; children: ReactNode }) {
  const { last, locale } = order;
  const [Sheet, setSheet] = useState<typeof ReorderSheet | null>(null);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"ready" | "opening" | "failed" | "forgotten">("ready");
  const forSale = last.lines.some((line) => line.most > 0);

  useEffect(() => whenIdle(() => void loadSheet().catch(() => undefined)), []);

  async function openSheet() {
    warmOrderRoute(ORDER_ENDPOINT);
    setState("opening");
    try {
      const loaded = await loadSheet();
      setSheet(() => loaded);
      setOpen(true);
      setState("ready");
    } catch {
      setState("failed");
    }
  }
  const early = useEarlyTap(() => void openSheet());

  // The last of it can run out while the sheet is open; then the card says so.
  if (!forSale && !Sheet) return null;
  return (
    <section className={className}>
      <div className={cn(SOFT_CARD, "mx-auto max-w-2xl p-4")}>
        {state === "forgotten" ? (
          <p role="status" className="text-center font-bk-body text-[15px] font-bold">{resolveI18n(R.forgotten, locale)}</p>
        ) : (
          <>
            {children}
            {forSale ? (
              <button type="button" onClick={() => void openSheet()} aria-busy={state === "opening" || undefined} className={cn(SOFT_PRIMARY, "mt-3.5 min-h-[54px]", readingRowClass(locale))} {...early}>
                <bdi className="font-bk-display text-[17px] font-bold">{resolveI18n(R.again, locale)}</bdi>
                {state === "opening" ? <MaterialIcon name="progress_activity" className="animate-spin text-xl motion-reduce:animate-none" /> : null}
              </button>
            ) : null}
            {state === "failed" || !forSale ? (
              <p role="alert" className="mt-2.5 text-center font-bk-body text-sm font-bold text-bk-danger">{resolveI18n(forSale ? R.notOpened : R.allGone, locale)}</p>
            ) : null}
          </>
        )}
      </div>
      {Sheet && forSale && state !== "forgotten" ? (
        <Sheet
          {...order}
          open={open}
          onClose={() => setOpen(false)}
          onForgotten={() => setState("forgotten")}
        />
      ) : null}
    </section>
  );
}
