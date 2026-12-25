"use client";

import { useState } from "react";
import { Wand2 } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { parseWholeNumber } from "@/lib/utils";

const FIRST_PERCENT = 15;
const MOST_PERCENT = 90;

/** Shows while ticked products wait for a wholesale price: fills them all from the store's, so much cheaper. */
export function FillPrices({ waiting, onFill }: { waiting: number; onFill: (percent: number) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [percent, setPercent] = useState(FIRST_PERCENT);
    return (
        <div dir={dir} className="mx-4 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-[#ffd29a]/35 px-4 py-3 text-[13px] text-foreground dark:bg-[#ffd29a]/12">
            <b className="font-semibold">{t("priceList.fill", { count: waiting })}</b>
            <span className="ms-auto flex items-center gap-2">
                <label className="flex items-center gap-2">
                    {t("priceList.fill.percent")}
                    <span dir="ltr" className="relative">
                        <input
                            inputMode="numeric"
                            value={percent || ""}
                            onChange={(e) => {
                                const typed = e.target.value.trim() ? parseWholeNumber(e.target.value) : 0;
                                if (typed !== null) setPercent(Math.min(typed, MOST_PERCENT));
                            }}
                            className="h-9 w-16 rounded-[10px] border border-[var(--card-border)] bg-[var(--card-bg)] pe-6 ps-2 text-center text-sm font-bold tabular-nums outline-none focus:border-[var(--ink)] dark:focus:border-white/60"
                        />
                        <span aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted">%</span>
                    </span>
                </label>
                <button type="button" onClick={() => onFill(percent)} className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[var(--ink)] px-3 text-[13px] font-semibold text-white transition-opacity hover:opacity-90">
                    <Wand2 className="h-3.5 w-3.5" aria-hidden />
                    {t("priceList.fill.go")}
                </button>
            </span>
        </div>
    );
}
