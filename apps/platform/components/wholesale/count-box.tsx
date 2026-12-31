"use client";

import { Minus, Plus } from "lucide-react";
import { toLatinDigits } from "@scheniders/shared";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./look";

interface CountBoxProps {
    /** null = not counted yet, which is not the same as none. */
    value: number | null;
    most: number;
    onChange: (value: number | null) => void;
    id: string;
    label: string;
    lessLabel: string;
    moreLabel: string;
}

const HAND = "grid h-full w-11 shrink-0 place-items-center rounded-[13px] text-foreground hover:bg-foreground/[0.07] disabled:text-foreground/25 disabled:hover:bg-transparent";

/** How many are still there: typed, or one less and one more from what should be there. */
export function CountBox({ value, most, onChange, id, label, lessLabel, moreLabel }: CountBoxProps) {
    const type = (text: string) => {
        const digits = toLatinDigits(text).replace(/\D/g, "").slice(0, 6);
        onChange(digits ? Math.min(most, Number(digits)) : null);
    };
    return (
        <div className={cn("flex h-[50px] w-[148px] items-center rounded-[14px] border bg-white dark:bg-white/[0.05]", value === null ? "border-[#ffb45c] shadow-[inset_0_0_0_1px_#ffb45c]" : "border-foreground/60")}>
            <button type="button" aria-label={lessLabel} disabled={value === 0} onClick={() => onChange((value ?? most) - 1)} className={HAND}><Minus className="size-4" aria-hidden="true" /></button>
            <input
                id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="؟" aria-label={label} value={value ?? ""} onChange={(e) => type(e.target.value)} onFocus={(e) => e.target.select()}
                className={cn("h-full min-w-0 flex-1 bg-transparent text-center text-xl font-bold text-foreground outline-none placeholder:text-muted-foreground", DISPLAY)}
            />
            <button type="button" aria-label={moreLabel} disabled={value === most} onClick={() => onChange(value === null ? most : value + 1)} className={HAND}><Plus className="size-4" aria-hidden="true" /></button>
        </div>
    );
}
