import type { ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./look";

interface StepperProps {
    value: ReactNode;
    unit?: string;
    /** Said by a screen reader: "one carton less". */
    lessLabel: string;
    moreLabel: string;
    /** null = it cannot go further that way. */
    onLess: (() => void) | null;
    onMore: (() => void) | null;
    /** There is something in it. */
    on?: boolean;
    className?: string;
}

const HAND = "grid h-full w-10 shrink-0 place-items-center rounded-[13px] text-foreground hover:bg-foreground/[0.07] disabled:text-foreground/25 disabled:hover:bg-transparent";

/** One less, the number, one more. */
export function Stepper({ value, unit, lessLabel, moreLabel, onLess, onMore, on = false, className }: StepperProps) {
    return (
        <div className={cn("flex h-11 items-center rounded-[14px] border bg-white dark:bg-white/[0.05]", on ? "border-foreground/60" : "border-(--card-border)", className)}>
            <button type="button" aria-label={lessLabel} disabled={!onLess} onClick={() => onLess?.()} className={HAND}><Minus className="size-4" aria-hidden="true" /></button>
            <span className={cn("grid min-w-8 flex-1 justify-items-center text-lg font-bold leading-none tabular-nums", DISPLAY, on || !unit ? "text-foreground" : "text-muted-foreground")}>
                {value}
                {unit && <small className="mt-0.5 text-[12px] font-semibold leading-none text-muted-foreground">{unit}</small>}
            </span>
            <button type="button" aria-label={moreLabel} disabled={!onMore} onClick={() => onMore?.()} className={HAND}><Plus className="size-4" aria-hidden="true" /></button>
        </div>
    );
}
