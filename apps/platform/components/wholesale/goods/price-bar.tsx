"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { PRICE_STEP } from "@scheniders/shared/wholesale";
import type { PricedRow } from "@/lib/wholesale/price-sheet";
import { cn } from "@/lib/utils";
import { AmountField } from "../amount-field";
import { DISPLAY } from "../look";

interface PriceBarProps {
    row: PricedRow;
    label: string;
    disabled: boolean;
    onPrice: (price: number) => void;
}

/** From nothing to the online price: his cost, his earning up to the red handle, and the shop's after it. Dragged, or typed over the handle. */
export function PriceBar({ row, label, disabled, onPrice }: PriceBarProps) {
    const [typed, setTyped] = useState<number | null>(null);
    // A price over the online one, or a cost over it, still stands on the bar.
    const end = Math.max(row.online, row.base, row.cost ?? 0, PRICE_STEP);
    const at = (money: number) => `${(Math.min(money, end) / end) * 100}%`;
    const cost = row.cost ?? 0;
    const loses = row.cost !== null && row.base < cost;
    const settle = () => {
        if (typed !== null && typed >= PRICE_STEP && typed !== row.base) onPrice(typed);
        setTyped(null);
    };
    return (
        <div dir="ltr" className="relative pt-[34px]">
            <div className="relative h-8 overflow-hidden rounded-[11px] border border-foreground/10 bg-[#ede4d1] dark:bg-white/15">
                {row.cost === null
                    ? <i className="absolute inset-y-0 left-0 bg-[repeating-linear-gradient(115deg,#3a322c_0_7px,#7a6d62_7px_11px)]" style={{ width: at(row.base) }} />
                    : <>
                        <i className={cn("absolute inset-y-0 left-0", loses ? "bg-[#d91f36]" : "bg-[#ffc078]")} style={{ width: at(Math.max(row.base, cost)) }} />
                        <i className="absolute inset-y-0 left-0 bg-[#3a322c] dark:bg-[#6b6055]" style={{ width: at(Math.min(cost, row.base)) }} />
                    </>}
            </div>
            <i aria-hidden="true" className="pointer-events-none absolute bottom-[-6px] h-11 w-4 -translate-x-1/2 rounded-[7px] border-4 border-[#d91f36] bg-white" style={{ left: at(row.base) }} />
            <input
                type="range" aria-label={label} disabled={disabled} min={PRICE_STEP} max={end} step={PRICE_STEP} value={row.base}
                onChange={(e) => onPrice(Number(e.target.value))}
                className="absolute inset-x-0 bottom-[-6px] h-11 w-full cursor-ew-resize touch-pan-y opacity-0 disabled:cursor-default"
            />
            <label className="absolute top-0 flex h-7 -translate-x-1/2 items-center gap-1 rounded-[9px] bg-[#f1ebdf] dark:bg-white/[0.08] px-2.5" style={{ left: `clamp(52px, ${at(row.base)}, calc(100% - 52px))` }}>
                <AmountField
                    aria-label={label} disabled={disabled} value={typed ?? row.base} onAmount={setTyped} onFocus={(e) => e.target.select()} onBlur={settle}
                    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
                    className={cn("w-[66px] bg-transparent text-right text-[17px] font-bold text-foreground outline-none", DISPLAY)}
                />
                {!disabled && <Pencil className="size-3.5 text-[#c9252f]" aria-hidden="true" />}
            </label>
        </div>
    );
}
