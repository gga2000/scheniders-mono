"use client";

import { HandCoins } from "lucide-react";
import { useTextDir } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";
import type { CreateOrderModel } from "./use-create-order-model";

/** Under the phone: this number holds sorry credit, it comes off by itself, and a press leaves it for another time. */
export function CreateOrderCredit({ m }: { m: CreateOrderModel }) {
    const dir = useTextDir();
    const { t, credit } = m;
    if (credit.left === 0) return null;
    return (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#e0b27a] bg-[#ffd29a]/30 px-3 py-2 dark:border-[#ffd29a]/35 dark:bg-[#ffd29a]/10" data-create-order-credit={credit.skipped ? "off" : "on"}>
            <HandCoins className="size-[18px] shrink-0 text-[#6a2a35] dark:text-[#ffd29a]" aria-hidden="true" />
            <p dir={dir} className="min-w-0 flex-1 text-left text-[12.5px] leading-snug">
                <span className="block font-bold tabular-nums text-[#6a2a35] dark:text-[#ffd29a]">{t("credit.order.line", { amount: formatIQD(credit.left) })}</span>
                <span className="block text-foreground/75">{t(credit.skipped ? "credit.order.off" : "credit.order.on")}</span>
            </p>
            <button
                type="button"
                onClick={credit.toggle}
                className="inline-flex h-8 shrink-0 items-center rounded-lg border border-[#e0b27a] bg-[var(--card-bg)] px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-[var(--background)] dark:border-[#ffd29a]/35"
            >
                {t(credit.skipped ? "credit.order.use" : "credit.order.skip")}
            </button>
        </div>
    );
}
