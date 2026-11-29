"use client";

// =====================================================================
// DeliveryChips — «اليوم 5 إلى 8 المسا», «باچر 10 إلى 1 الظهر»…
// =====================================================================
// The store's open delivery choices as a row of chips; tapping one saves
// it (helpers/delivery-choice). Resolved only after mount: pages are
// cached, so a server-drawn "today" could be yesterday. Until then, and
// for a store with no schedule, nothing is drawn. Re-resolved every
// minute, so a window that closes while the page is open leaves the row
// and the saved choice with it.
// =====================================================================

import { useEffect, useMemo, useState } from "react";
import {
  deliveryOptions,
  parseDeliverySchedule,
  type DeliveryOption,
  type LocaleCode,
} from "@scheniders/shared";
import { choiceFor, deliveryDayLabel, deliveryTimeLabel, useDeliveryChoice } from "./delivery-choice";
import { readsRtl } from "./reading";
import { cn, PRESSABLE } from "./utils";

/** The open options at "now", resolved on the client and kept current. */
export function useDeliveryOptions(rawSchedule: unknown): DeliveryOption[] | null {
  const schedule = useMemo(() => parseDeliverySchedule(rawSchedule), [rawSchedule]);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    if (!schedule) return;
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, [schedule]);
  return useMemo(() => (schedule && now ? deliveryOptions(schedule, now) : null), [schedule, now]);
}

/** The saved choice for this store while it is still open, else null. Clears a closed one. */
export function useOpenDeliveryChoice(
  tenantId: string,
  options: DeliveryOption[] | null,
): DeliveryOption | null {
  const saved = useDeliveryChoice((s) => choiceFor(s.choice, tenantId));
  const clear = useDeliveryChoice((s) => s.clear);
  useEffect(() => {
    void useDeliveryChoice.persist.rehydrate();
  }, []);
  const open = options && saved ? options.find((o) => o.date === saved.date && o.window_id === saved.window_id) ?? null : null;
  useEffect(() => {
    if (options && saved && !open) clear();
  }, [options, saved, open, clear]);
  return open;
}

export function DeliveryChips({
  tenantId,
  options,
  selected,
  locale,
  labelledBy,
  invalid = false,
}: {
  tenantId: string;
  options: DeliveryOption[];
  selected: DeliveryOption | null;
  locale: LocaleCode;
  /** Id of the heading that names the row. */
  labelledBy?: string;
  /** Drawn with the danger ring when the checkout asked for a choice. */
  invalid?: boolean;
}) {
  const choose = useDeliveryChoice((s) => s.choose);
  return (
    // The document is LTR in every locale: in Arabic the row takes a
    // right-to-left direction, so the soonest day sits on the right, the
    // later ones scroll in from the left, and each chip reads from its right.
    <div
      role="group"
      aria-labelledby={labelledBy}
      data-delivery-chips
      className={cn(
        "-mx-bk-md flex gap-bk-xs overflow-x-auto px-bk-md pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        readsRtl(locale) && "[direction:rtl]",
      )}
    >
      {options.map((o) => {
        const on = selected !== null && selected.date === o.date && selected.window_id === o.window_id;
        return (
          <button
            key={`${o.date}:${o.window_id}`}
            type="button"
            aria-pressed={on}
            data-delivery-chip={`${o.date}:${o.window_id}`}
            onClick={() => choose({ tenant_id: tenantId, date: o.date, window_id: o.window_id })}
            className={cn(
              "flex min-h-11 flex-none flex-col items-start rounded-bk-card px-4 py-3 text-start font-bk-body transition-[background-color,color,transform] duration-300",
              on ? "scale-[1.03] bg-bk-ink text-bk-surface" : "bg-bk-surface-alt text-bk-ink",
              invalid && !on && "ring-2 ring-bk-danger",
              PRESSABLE,
            )}
          >
            <span className="text-[15px] font-semibold leading-normal">{deliveryDayLabel(o, locale)}</span>
            <span className={cn("text-xs font-medium leading-normal", on ? "opacity-80" : "text-bk-ink-soft")}>
              {deliveryTimeLabel(o, locale)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
