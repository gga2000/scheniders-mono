"use client";

import type { LucideIcon } from "lucide-react";

export interface StageStep<T extends string> {
    value: T;
    text: string;
    /** Shown in the text's place, which screen readers still say. */
    icon?: LucideIcon;
}

/** A few ways to look at the shop on the stage, one of them picked. */
export function StageSteps<T extends string>({ label, steps, value, onPick, className = "" }: {
    label: string;
    steps: readonly StageStep<T>[];
    /** Null while none of them is what the stage shows. */
    value: T | null;
    onPick: (value: T) => void;
    className?: string;
}) {
    return (
        <div role="group" aria-label={label} data-slide-pick="" className={`looks-steps ${className}`}>
            {steps.map(({ value: step, text, icon: Icon }) => (
                <button key={step} type="button" aria-pressed={step === value} aria-label={Icon && text} title={Icon && text} onClick={() => onPick(step)}>
                    {Icon ? <Icon className="size-5" aria-hidden="true" /> : text}
                </button>
            ))}
        </div>
    );
}
