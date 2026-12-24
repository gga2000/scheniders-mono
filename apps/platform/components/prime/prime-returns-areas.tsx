"use client";

import { ChevronDown } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { getGovernorateByCode } from "@/lib/address-validator";
import { primeReturnTone, type PrimeReturnTone } from "@/lib/prime/return-tone";
import type { PrimeReturnsArea } from "@/lib/prime/returns";
import { cn, formatCount } from "@/lib/utils";
import { PrimeReasonBars } from "./prime-reason-bars";
import { PRIME_AREA_MIN_PARCELS } from "./prime-returns-map";

export const PRIME_TONE_TEXT: Readonly<Record<PrimeReturnTone, string>> = {
    good: "text-[#165C39] dark:text-emerald-300",
    ok: "text-foreground",
    warn: "text-[#8A4B00] dark:text-amber-300",
    bad: "text-[#8F1D13] dark:text-rose-300",
};
const REASONS_SHOWN = 4;

/** The governorates beside the map, most parcels first; the picked one opens to its days and why parcels come back from it. */
export function PrimeReturnsAreas({ areas, selected, onSelect }: { areas: readonly PrimeReturnsArea[]; selected: string | null; onSelect: (code: string | null) => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const known = areas.filter((a) => a.governorate !== null).sort((a, b) => b.parcels - a.parcels);
    const nameOf = (code: string) => {
        const place = getGovernorateByCode(code);
        return place ? (language === "ar" ? place.nameAr : place.nameEn) : code;
    };
    return (
        <>
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-bold text-foreground">{t("prime.returns.areas")}</h2>
                <span className="text-xs text-muted">{t("prime.desk.arrives")}</span>
            </div>
            <ul className="-mx-2 flex max-h-[520px] flex-col overflow-y-auto">
                {known.map((a) => {
                    const code = a.governorate ?? "";
                    const open = selected === code;
                    return (
                        <li key={code} data-prime-area={code} className={cn("rounded-2xl transition-colors", open && "bg-[#F7F5F1] dark:bg-white/[0.05]")}>
                            <button type="button" aria-expanded={open} onClick={() => onSelect(open ? null : code)} className="flex h-11 w-full items-center gap-2 rounded-2xl px-2.5 text-sm hover:bg-[#F7F5F1] dark:hover:bg-white/[0.05]">
                                <span className="flex min-w-0 flex-1 items-baseline gap-2">
                                    <b className="truncate font-semibold text-foreground">{nameOf(code)}</b>
                                    <span dir={dir} className="shrink-0 text-xs text-muted tabular-nums">
                                        {t("prime.desk.parcels", { count: a.parcels })}
                                    </span>
                                </span>
                                <b className={cn("tabular-nums", a.parcels < PRIME_AREA_MIN_PARCELS ? "text-muted" : PRIME_TONE_TEXT[primeReturnTone(a.rate)])}>{Math.round(100 - a.rate)}%</b>
                                <ChevronDown aria-hidden="true" className={cn("h-4 w-4 text-[#A8A29E] transition-transform", open && "rotate-180")} />
                            </button>
                            {open && (
                                <div className="flex flex-col gap-3 px-2.5 pb-3.5 pt-1">
                                    <p dir={dir} className="text-left text-[13px] text-muted">
                                        {t("prime.desk.areaReturned", { returned: formatCount(a.returned), total: formatCount(a.parcels) })}
                                        {a.days !== null && <> · {t("prime.desk.areaDays", { n: a.days })}</>}
                                    </p>
                                    {a.reasons.length > 0 && <PrimeReasonBars reasons={a.reasons} limit={REASONS_SHOWN} />}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
