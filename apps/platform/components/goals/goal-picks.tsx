"use client";

import type { ReactNode } from "react";
import { useTextDir } from "@/hooks/use-language";
import { GOAL_PICK_ORDER, type GoalPick } from "@/lib/goals/shop-day";
import { cn } from "@/lib/utils";
import { NUMBER_FACE } from "./number-face";

interface GoalPicksProps {
    picks: Record<GoalPick, number>;
    /** What each of them is: «مثل أيامك العادية». */
    say: (id: GoalPick) => string;
    /** The number in its big type; as it is when left out. */
    write?: (goal: number) => ReactNode;
    onPick: (goal: number) => void;
    /** The goal under the pointer, and null when it leaves. */
    onPoint?: (goal: number | null) => void;
    disabled?: boolean;
    /** The number chosen so far, in the window that has a save button. */
    chosen?: number | null;
    className?: string;
}

/** Three goals from the shop's own numbers, one tap each. */
export function GoalPicks({ picks, say, write = String, onPick, onPoint, disabled, chosen, className }: GoalPicksProps) {
    const dir = useTextDir();
    return (
        <div className={cn("grid grid-cols-3 gap-3 @max-[52rem]:gap-2", className)} onPointerLeave={() => onPoint?.(null)}>
            {GOAL_PICK_ORDER.map((id) => {
                const on = chosen === picks[id];
                return (
                    <button
                        key={id}
                        type="button"
                        disabled={disabled}
                        aria-pressed={chosen === undefined ? undefined : on}
                        onClick={() => onPick(picks[id])}
                        onPointerEnter={() => onPoint?.(picks[id])}
                        onFocus={() => onPoint?.(picks[id])}
                        data-testid={`goal-pick-${id}`}
                        className={cn(
                            "grid justify-items-center gap-1 rounded-2xl px-4 py-4 text-center @max-[52rem]:px-1 @max-[52rem]:py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d1715] disabled:opacity-60",
                            on ? "bg-[#d91f36] text-white" : "bg-[#fffdf8] text-[#1d1715] hover:bg-white",
                        )}
                    >
                        <span className={cn("text-[40px] font-bold leading-none @max-[52rem]:text-[32px]", NUMBER_FACE, !on && "text-[#c9252f]")}>{write(picks[id])}</span>
                        <span dir={dir} className="text-[13px] font-semibold">{say(id)}</span>
                    </button>
                );
            })}
        </div>
    );
}
