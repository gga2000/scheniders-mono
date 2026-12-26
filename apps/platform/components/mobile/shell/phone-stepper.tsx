"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";

const BUTTON = "grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-full active:scale-90 [&_svg]:h-5 [&_svg]:w-5";

interface PhoneStepperProps {
    /** What stands between the two buttons. */
    value: string;
    /** The last one: the minus takes the line out, so it is a bin. */
    last: boolean;
    onLess: () => void;
    onMore: () => void;
    /** What the buttons say to a screen reader. */
    labels: { less: string; more: string; remove: string };
    className?: string;
    /** For the number, in a test. */
    "data-testid"?: string;
}

/** One less, how many, one more: under the thumb, with the bin where the last minus was. */
export function PhoneStepper({ value, last, onLess, onMore, labels, className, "data-testid": testId }: PhoneStepperProps) {
    return (
        <span className={cn("flex shrink-0 items-center rounded-full bg-foreground/[0.06] text-foreground", className)}>
            <button type="button" onClick={onLess} aria-label={last ? labels.remove : labels.less} className={cn(BUTTON, last && "text-red-700 dark:text-red-300")}>
                {last ? <Trash2 aria-hidden="true" /> : <Minus aria-hidden="true" />}
            </button>
            <span className="min-w-6 whitespace-nowrap text-center text-[17px] font-extrabold tabular-nums" data-testid={testId}>{value}</span>
            <button type="button" onClick={onMore} aria-label={labels.more} className={BUTTON}>
                <Plus aria-hidden="true" />
            </button>
        </span>
    );
}
