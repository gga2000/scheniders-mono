import type { LocaleCode } from "@scheniders/shared";
import { RoadDot, RoadHome, RoadLine, RoadVan, roadStop, roadStyle, useRoad } from "@scheniders/sections/helpers/order-road";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { cn } from "@scheniders/sections/helpers/utils";
import type { OrderPageOrder } from "@/lib/order-page-view";
import type { Say } from "./parts";
import { STEP_NAMES } from "./strings";

/** One icon a step, the same as the tracker's. */
const STEP_ICONS = ["receipt_long", "check_circle", "local_shipping", "home"] as const;

/** The truck faces the house, wherever the reading side puts it. */
const StepIcon = ({ step, rtl }: { step: number; rtl: boolean }) => (
  <MaterialIcon name={STEP_ICONS[step]} className={cn("bk-road-sign text-xl", rtl && STEP_ICONS[step] === "local_shipping" && "-scale-x-100")} />
);

/** Where each stage stands on the way; a closed or returning order has no way left to show. */
const STEP: Partial<Record<OrderPageOrder["stage"], number>> = { placed: 0, awaiting_confirmation: 0, no_response: 0, confirmed: 1, shipped: 2, delivered: 3 };

/** Still on its way to the shopper, so when it lands is still news. */
export const stillComing = (stage: OrderPageOrder["stage"]): boolean => STEP[stage] !== undefined && stage !== "delivered";

/** The order's way to the door: four stops on one line, the one it is at in the store's own colour. A van drives there. */
export function Journey({ stage, locale, t }: { stage: OrderPageOrder["stage"]; locale: LocaleCode; t: Say }) {
  const at = STEP[stage];
  return at === undefined ? null : <Stops at={at} locale={locale} t={t} />;
}

function Stops({ at, locale, t }: { at: number; locale: LocaleCode; t: Say }) {
  const rtl = readsRtl(locale);
  const road = useRoad(at);
  return (
    // Each drive is drawn anew, so its movements start together.
    <div key={`${road.from}-${road.to}`} className="relative mt-5" style={roadStyle(road, STEP_NAMES.length - 1)}>
      <RoadLine rtl={rtl} className="inset-x-[12.5%] top-[19px] h-[3px]" />
      <ol className={cn("relative flex", readingRowClass(locale))}>
        {STEP_NAMES.map((name, i) => {
          const lit = roadStop(road, i);
          return (
            <li key={name.en} aria-current={i === at ? "step" : undefined} className="min-w-0 flex-1 text-center">
              <span aria-hidden="true" className="relative mx-auto block h-10 w-10">
                {i > at ? (
                  <span className={cn(DISC, "border-bk border-bk-divider bg-bk-surface-alt text-bk-ink-faint")}>
                    <StepIcon step={i} rtl={rtl} />
                  </span>
                ) : i > road.from ? (
                  <RoadDot />
                ) : null}
                {i <= at ? (
                  <span
                    className={cn(DISC, i < at ? "bg-bk-ink text-bk-surface" : "bg-bk-primary text-bk-on-primary ring-4 ring-bk-ink/10", lit.className)}
                    style={lit.style}
                  >
                    {i === STEP_NAMES.length - 1 ? <RoadHome /> : <StepIcon step={i} rtl={rtl} />}
                  </span>
                ) : null}
              </span>
              <span className={cn("mt-2 block font-bk-body text-[12px] leading-tight", i === at ? "font-bold text-bk-ink" : "text-bk-ink-soft")}>{t(name)}</span>
            </li>
          );
        })}
      </ol>
      <RoadVan road={road} rtl={rtl} className="inset-x-[12.5%] top-0 h-[21px]" />
    </div>
  );
}

const DISC = "absolute inset-0 flex items-center justify-center rounded-bk-pill";
