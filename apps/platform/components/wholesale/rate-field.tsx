"use client";

import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { readRate } from "@/lib/wholesale/price-sheet";
import { cn, formatCount } from "@/lib/utils";
import { AmountField } from "./amount-field";
import { FIELD, RED_WORDS } from "./look";

const LIKE = 1500;

/** The dollar one bill or one payment is counted at: 1,520, or 152,000 for a hundred. It gives 0 while it is not a dollar. */
export function RateField({ id, value, onRate, className }: { id: string; value: number; onRate: (rate: number) => void; className?: string }) {
    const { t } = useLanguage();
    const [typed, setTyped] = useState(value);
    const bad = typed > 0 && readRate(typed) === null;
    return (
        <>
            <AmountField
                id={id} value={typed} placeholder={formatCount(LIKE)} aria-invalid={bad}
                onAmount={(next) => { setTyped(next); onRate(readRate(next) ?? 0); }} onBlur={() => setTyped(readRate(typed) ?? typed)} className={cn(FIELD, "text-right font-bold", className)}
            />
            {bad && <p role="alert" className={cn("text-sm font-semibold", RED_WORDS)}>{t("wholesale.rate.notOne")}</p>}
        </>
    );
}
