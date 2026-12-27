"use client";

import { useLanguage } from "@/hooks/use-language";
import { MoneyPageFrame, ProfitField } from "./money-parts";

/** The figures before they are in: grey shapes of their size. */
export function MoneyFiguresOutline() {
    const { t } = useLanguage();
    return (
        <div role="status" aria-label={t("common.loading")} className="space-y-7">
            <ProfitField>
                <span className="mx-6 mt-7 h-4 w-24 rounded-full bg-white/15" />
                <span className="mx-6 mb-72 mt-4 h-14 w-56 rounded-full bg-white/15" />
            </ProfitField>
            <div className="h-[340px] rounded-[24px] bg-(--card-bg)" />
        </div>
    );
}

/** The phone's Money page while its code is on the way. */
export function MoneyOutline() {
    return (
        <MoneyPageFrame>
            <div className="-mx-4 flex gap-2 overflow-hidden px-4 py-2">{[96, 110, 116, 104].map((width) => <span key={width} style={{ width }} className="h-11 shrink-0 rounded-full bg-(--card-bg)" />)}</div>
            <MoneyFiguresOutline />
        </MoneyPageFrame>
    );
}
