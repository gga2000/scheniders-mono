import type { LocaleCode } from "@scheniders/shared";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import type { OrderPageOrder } from "@/lib/order-page-view";
import type { Say } from "./parts";
import { STEP_NAMES } from "./strings";

/** One icon a step, the same as the tracker's. */
const STEP_ICONS = ["receipt_long", "check_circle", "local_shipping", "home"] as const;

/** Where each stage stands on the way; a closed or returning order has no way left to show. */
const STEP: Partial<Record<OrderPageOrder["stage"], number>> = { placed: 0, awaiting_confirmation: 0, no_response: 0, confirmed: 1, shipped: 2, delivered: 3 };

/** Still on its way to the shopper, so when it lands is still news. */
export const stillComing = (stage: OrderPageOrder["stage"]): boolean => STEP[stage] !== undefined && stage !== "delivered";

/** The order's way to the door: four stops on one line, the one it is at in the store's own colour. */
export function Journey({ stage, locale, t }: { stage: OrderPageOrder["stage"]; locale: LocaleCode; t: Say }) {
  const at = STEP[stage];
  if (at === undefined) return null;
  const rtl = readsRtl(locale);
  return (
    <ol className={cn("mt-5 flex", readingRowClass(locale))}>
      {STEP_NAMES.map((name, i) => (
        <li key={name.en} aria-current={i === at ? "step" : undefined} className="relative min-w-0 flex-1 text-center">
          {i > 0 ? (
            <span aria-hidden="true" className={cn("absolute top-[19px] h-[3px] w-full", rtl ? "left-1/2" : "right-1/2", i <= at ? "bg-bk-ink" : "bg-bk-divider")} />
          ) : null}
          <span
            aria-hidden="true"
            className={cn(
              "relative z-10 mx-auto flex h-10 w-10 items-center justify-center rounded-bk-pill",
              i < at && "bg-bk-ink text-bk-surface",
              i === at && "bg-bk-primary text-bk-on-primary ring-4 ring-bk-ink/10",
              i > at && "border-bk border-bk-divider bg-bk-surface-alt text-bk-ink-faint",
            )}
          >
            <MaterialIcon name={STEP_ICONS[i]} className="text-xl" />
          </span>
          <span className={cn("mt-2 block font-bk-body text-[12px] leading-tight", i === at ? "font-bold text-bk-ink" : "text-bk-ink-soft")}>{t(name)}</span>
        </li>
      ))}
    </ol>
  );
}
