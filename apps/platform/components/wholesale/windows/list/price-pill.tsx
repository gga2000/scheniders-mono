"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { PRICE_STEP } from "@scheniders/shared/wholesale";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import type { ListRow } from "@/lib/wholesale/list-draft";
import { cn, formatCount } from "@/lib/utils";
import { Amount } from "../../amount";
import { AmountField } from "../../amount-field";
import { DISPLAY, RED_WORDS } from "../../look";

const PILL = "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[11px] px-3 text-[16px] font-bold";

/** The price of a piece on this list. Pressed, it becomes a box to write the shop's own price in. */
export function PricePill({ row, onPrice }: { row: ListRow; onPrice: (price: number) => void }) {
    const { t } = useLanguage();
    const [typed, setTyped] = useState<number | null>(null);
    if (typed !== null) {
        const settle = () => {
            setTyped(null);
            if (typed < PRICE_STEP) toast.warning(t("wholesale.write.leastPrice", { amount: formatCount(PRICE_STEP) }));
            else if (typed !== row.price) onPrice(typed);
        };
        return (
            <AmountField
                autoFocus aria-label={t("wholesale.write.priceOf", { name: row.name })} value={typed} onAmount={setTyped} onFocus={(e) => e.target.select()} onBlur={settle}
                onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                className={cn(PILL, DISPLAY, "w-[104px] border-2 border-foreground bg-white text-foreground outline-none dark:bg-white/10")}
            />
        );
    }
    return (
        <button
            type="button" aria-label={t("wholesale.write.priceOf", { name: row.name })} onClick={() => setTyped(row.price)}
            className={cn(PILL, DISPLAY, row.doubt ? cn("bg-[#d91f36]/12", RED_WORDS) : row.own ? "bg-[#ffd29a] text-[#4a2d08]" : "bg-[#f1ebdf] dark:bg-white/[0.08] text-foreground hover:bg-[#e7decf] dark:hover:bg-white/[0.14]")}
        >
            {row.bulkFrom !== null && <s className="text-sm font-semibold opacity-60"><Amount value={row.bulkFrom} /></s>}
            <Amount value={row.price} /><Pencil className="size-3.5 opacity-70" aria-hidden="true" />
        </button>
    );
}
