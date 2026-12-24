"use client";

import { useLanguage } from "@/hooks/use-language";
import { primeNudgeDays, type PrimeTicketTurn } from "@/lib/prime/ticket-turn";

const tag = "mt-1 inline-flex h-5 items-center self-start rounded-full px-2 text-[11px] font-bold";

/** Whose turn a ticket is: «بانتظارك» when Prime answered, «ينتظر برايم من يومين» once Prime is slow; a quiet «ينتظر برايم» while Prime still has time. */
export function PrimeTurnTag({ turn, now }: { turn: PrimeTicketTurn | undefined; now: number }) {
    const { t } = useLanguage();
    if (turn?.waitsOn === "shop") {
        return (
            <span data-prime-turn="shop" className={`${tag} bg-[#E7F3EC] text-[#165C39] dark:bg-emerald-400/15 dark:text-emerald-200`}>
                {t("prime.turn.shop")}
            </span>
        );
    }
    const days = primeNudgeDays(turn, now);
    if (days === null) {
        return turn ? (
            <span data-prime-turn="prime" className={`${tag} bg-[#F1EFEA] text-[#57534E] dark:bg-white/10 dark:text-white/70`}>
                {t("prime.turn.waiting")}
            </span>
        ) : null;
    }
    return (
        <span data-prime-turn="prime" className={`${tag} bg-[#FDF0DC] text-[#8A4B00] dark:bg-amber-400/15 dark:text-amber-200`}>
            {t("prime.turn.prime", { count: days })}
        </span>
    );
}
