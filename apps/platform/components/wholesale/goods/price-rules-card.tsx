"use client";

import type { ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { PriceRulesToSave } from "@/lib/wholesale/calls";
import { cn, formatCount } from "@/lib/utils";
import { CARD, DISPLAY } from "../look";
import { Segments } from "../segments";
import { Slider } from "../slider";
import { useWholesaleWindow } from "../window-context";

const FROM_DOZENS = [2, 3, 4, 6] as const;
const SHARE = { min: 35, max: 75 };
const BIG_OFF = 3000;
const BULK_OFF = 2000;

/** Three handles that price everything at once. */
export function PriceRulesCard({ rules, byHand, onRules }: { rules: PriceRulesToSave; byHand: number; onRules: (rules: PriceRulesToSave) => void }) {
    const { t } = useLanguage();
    const { mayWrite } = useWholesaleWindow();
    const set = (change: Partial<PriceRulesToSave>) => onRules({ ...rules, ...change });
    return (
        <section className={cn(CARD, "grid content-between gap-3 px-6 py-5 max-md:px-5")}>
            <Handle id="wholesale-share" title={t("wholesale.rules.share")} shown={`${rules.price_percent}%`} from={`${SHARE.min}%`} to={`${SHARE.max}%`}>
                <Slider id="wholesale-share" disabled={!mayWrite} min={SHARE.min} max={SHARE.max} step={1} value={rules.price_percent} onChange={(e) => set({ price_percent: Number(e.target.value) })} />
            </Handle>
            <Handle id="wholesale-big" title={t("wholesale.rules.big")} shown={formatCount(rules.big_off)} from="0" to={formatCount(BIG_OFF)}>
                <Slider id="wholesale-big" disabled={!mayWrite} min={0} max={BIG_OFF} step={250} value={rules.big_off} onChange={(e) => set({ big_off: Number(e.target.value) })} />
            </Handle>
            <Handle id="wholesale-bulk" title={t("wholesale.rules.bulk", { count: rules.bulk_dozens })} shown={formatCount(rules.bulk_off)} from="0" to={formatCount(BULK_OFF)}>
                <Slider id="wholesale-bulk" disabled={!mayWrite} min={0} max={BULK_OFF} step={250} value={rules.bulk_off} onChange={(e) => set({ bulk_off: Number(e.target.value) })} />
            </Handle>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <span className="text-[15px] font-semibold text-muted-foreground">{t("wholesale.rules.from")}</span>
                <Segments label={t("wholesale.rules.from")} disabled={!mayWrite} options={FROM_DOZENS.map((n) => [n, String(n)] as const)} value={rules.bulk_dozens} onPick={(n) => set({ bulk_dozens: n })} className="w-48" />
            </div>
            {byHand > 0 && <p className="text-sm font-medium text-muted-foreground">{t("wholesale.rules.byHand", { count: byHand })}</p>}
        </section>
    );
}

function Handle({ id, title, shown, from, to, children }: { id: string; title: string; shown: string; from: string; to: string; children: ReactNode }) {
    return (
        <div>
            <label htmlFor={id} className="flex items-baseline justify-between gap-3 text-[17px] font-bold text-foreground">
                {title}
                <span className={cn("text-[32px] leading-none text-[#c9252f] dark:text-[#ff8a90]", DISPLAY)}>{shown}</span>
            </label>
            <div dir="ltr" className="mt-1.5 flex items-center gap-3 text-[13px] font-semibold tabular-nums text-muted-foreground"><span className="w-7">{from}</span>{children}<span className="w-9 text-right">{to}</span></div>
        </div>
    );
}
