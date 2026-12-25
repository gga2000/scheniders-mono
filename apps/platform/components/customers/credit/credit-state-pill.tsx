"use client";

import { useLanguage, useTextDir } from "@/hooks/use-language";
import { creditState, type CreditCard, type CreditState } from "@/lib/customer-credit";
import { baghdadDayKey } from "@/lib/order-window";
import { cn, formatIQD } from "@/lib/utils";

const TONE: Record<CreditState, string> = {
    waiting: "bg-[#ffd29a]/45 text-[#6a2a35] dark:bg-[#ffd29a]/15 dark:text-[#ffd29a]",
    used: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300",
    ended: "bg-stone-500/10 text-muted",
    takenBack: "bg-stone-500/10 text-muted",
};

/** What is left of one credit, or how it ended. */
export function CreditStatePill({ credit }: { credit: Pick<CreditCard["credits"][number], "amount_iqd" | "used_iqd" | "last_day" | "cancelled_at"> }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const state = creditState(credit, baghdadDayKey());
    return (
        <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-bold tabular-nums max-md:text-[13px]", TONE[state])} data-credit-state={state}>
            <bdi dir={dir}>{t(`credit.state.${state}`, { amount: formatIQD(credit.amount_iqd - credit.used_iqd) })}</bdi>
        </span>
    );
}
